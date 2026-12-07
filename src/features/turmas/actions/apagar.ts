"use server";

import { revalidatePath } from "next/cache";

import { corpoDaAuditoria } from "@/core/auditoria/registrar";
import { exigirPermissao } from "@/core/auth/guards";
import { getAdminDb } from "@/core/firebase/admin";
import { COLECOES, type Colecao, type Turma } from "@/core/modelo";
import {
  motivoParaNaoApagar,
  NAO_CONTAM,
  SOMEM_COM_A_TURMA,
  type DependenciaDaTurma,
} from "@/features/turmas/domain/apagar";

/**
 * Apagar uma turma criada por engano.
 *
 * Só some turma vazia. A regra de quando está em
 * [`domain/apagar.ts`](../domain/apagar.ts); aqui está só como se descobre
 * o que aponta para ela.
 */

export interface ResultadoDeApagar {
  ok: boolean;
  erro?: string;
  vinculos?: number;
}

export async function apagarTurma(id: string): Promise<ResultadoDeApagar> {
  const sessao = await exigirPermissao("cadastros", "gerenciar");

  const db = getAdminDb();
  const referencia = db.collection(COLECOES.turmas).doc(id);
  const documento = await referencia.get();

  if (!documento.exists) {
    return { ok: false, erro: "Turma não encontrada." };
  }

  const turma = documento.data() as Turma;

  /*
    A varredura passa por **todas** as coleções, e não por uma lista de
    lançamentos conhecidos. Uma lista envelhece: a coleção criada no mês
    que vem não estaria nela, e a turma sumiria por baixo dela em
    silêncio. Varrer erra para o lado de recusar.

    `count()` em vez de ler os documentos: o número é tudo o que a frase
    precisa, e uma turma cheia tem centenas de notas.
  */
  const dependencias = await Promise.all(
    Object.values(COLECOES)
      .filter((colecao) => colecao !== COLECOES.turmas)
      // Ver `NAO_CONTAM`: a auditoria registra quem mexeu, não um uso.
      .filter((colecao) => !NAO_CONTAM.includes(colecao))
      .map(async (colecao): Promise<DependenciaDaTurma> => {
        const alvo = db.collection(colecao);

        const [porTurma, porTurmas] = await Promise.all([
          alvo.where("turmaId", "==", id).count().get(),
          alvo.where("turmaIds", "array-contains", id).count().get(),
        ]);

        return {
          colecao,
          quantos: porTurma.data().count + porTurmas.data().count,
        };
      }),
  );

  const motivo = motivoParaNaoApagar(dependencias);

  if (motivo) {
    return {
      ok: false,
      erro: `${motivo} Só é possível apagar turma vazia — o histórico de quem passou por ela fica onde está.`,
    };
  }

  const lote = db.batch();

  // O que some junto, e não impede: ver `SOMEM_COM_A_TURMA`.
  let vinculos = 0;
  for (const colecao of SOMEM_COM_A_TURMA as Colecao[]) {
    const docs = await db.collection(colecao).where("turmaId", "==", id).get();
    for (const doc of docs.docs) lote.delete(doc.ref);
    vinculos += docs.size;
  }

  lote.delete(referencia);

  lote.set(
    db.collection(COLECOES.auditoria).doc(),
    corpoDaAuditoria({
      colecao: COLECOES.turmas,
      documentoId: id,
      acao: "removeu",
      alteracoes: {
        codigo: { de: turma.codigo, para: null },
        anoLetivo: { de: turma.anoLetivo, para: null },
        vinculos: { de: vinculos, para: 0 },
      },
      autor: sessao,
      em: new Date().toISOString(),
    }),
  );

  await lote.commit();

  revalidatePath("/gestao/turmas");
  revalidatePath("/gestao/configuracoes/abertura");
  revalidatePath("/gestao/configuracoes/vinculos");
  revalidatePath("/gestao", "layout");

  return { ok: true, vinculos };
}
