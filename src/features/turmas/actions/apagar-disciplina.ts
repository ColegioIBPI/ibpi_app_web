"use server";

import { revalidatePath } from "next/cache";

import { corpoDaAuditoria } from "@/core/auditoria/registrar";
import { exigirPermissao } from "@/core/auth/guards";
import { getAdminDb } from "@/core/firebase/admin";
import { COLECOES, type Colecao, type Disciplina } from "@/core/modelo";
import {
  citaDisciplina,
  motivoParaNaoApagar,
  NAO_CONTAM,
  SOMEM_COM_A_DISCIPLINA,
  type DependenciaDaTurma,
} from "@/features/turmas/domain/apagar";

/**
 * Apagar uma disciplina criada por engano.
 *
 * Mesma regra das turmas — só some o que não tem nada dentro —, mas a
 * busca é outra, e é o que torna este arquivo diferente.
 *
 * **A disciplina aparece dentro de arrays.** Uma nota cita `disciplinaId`
 * no topo do documento, onde uma consulta alcança; mas o boletim guarda
 * uma linha por disciplina em `disciplinas[]`, e as dependências vivem em
 * `dependencias[]`. Nenhuma consulta do Firestore enxerga lá dentro.
 * Perguntar só pelos campos do topo responderia "não há nada" para uma
 * disciplina que está em sessenta boletins — e apagá-la deixaria cada um
 * deles com uma linha apontando para uma matéria que não existe.
 *
 * Por isso a varredura **lê os documentos e procura em profundidade**,
 * em vez de consultar campo por campo. Custa ler as coleções, e vale: é
 * uma ação rara, feita com confirmação, e o erro que ela evita é
 * silencioso.
 */

export interface ResultadoDeApagar {
  ok: boolean;
  erro?: string;
  vinculos?: number;
}

export async function apagarDisciplina(id: string): Promise<ResultadoDeApagar> {
  const sessao = await exigirPermissao("cadastros", "gerenciar");

  const db = getAdminDb();
  const referencia = db.collection(COLECOES.disciplinas).doc(id);
  const documento = await referencia.get();

  if (!documento.exists) {
    return { ok: false, erro: "Disciplina não encontrada." };
  }

  const disciplina = documento.data() as Disciplina;

  const dependencias = await Promise.all(
    Object.values(COLECOES)
      .filter((colecao) => colecao !== COLECOES.disciplinas)
      // A auditoria cita a disciplina porque registrou quem a criou, e o
      // registro sobrevive ao apagar de propósito. Varrê-la seria ler
      // centenas de documentos para descartar o resultado depois.
      .filter((colecao) => !NAO_CONTAM.includes(colecao))
      .map(async (colecao): Promise<DependenciaDaTurma> => {
        const snap = await db.collection(colecao).get();

        return {
          colecao,
          quantos: snap.docs.filter((doc) => citaDisciplina(doc.data(), id))
            .length,
        };
      }),
  );

  const motivo = motivoParaNaoApagar(
    dependencias,
    SOMEM_COM_A_DISCIPLINA,
    "A disciplina",
  );

  if (motivo) {
    return {
      ok: false,
      erro: `${motivo} Só é possível apagar disciplina que nunca foi usada — o que já foi lançado nela fica onde está.`,
    };
  }

  const lote = db.batch();

  let vinculos = 0;
  for (const colecao of SOMEM_COM_A_DISCIPLINA as Colecao[]) {
    const docs = await db
      .collection(colecao)
      .where("disciplinaId", "==", id)
      .get();

    for (const doc of docs.docs) lote.delete(doc.ref);
    vinculos += docs.size;
  }

  lote.delete(referencia);

  lote.set(
    db.collection(COLECOES.auditoria).doc(),
    corpoDaAuditoria({
      colecao: COLECOES.disciplinas,
      documentoId: id,
      acao: "removeu",
      alteracoes: {
        nome: { de: disciplina.nome, para: null },
        vinculos: { de: vinculos, para: 0 },
      },
      autor: sessao,
      em: new Date().toISOString(),
    }),
  );

  await lote.commit();

  revalidatePath("/gestao/disciplinas");
  revalidatePath("/gestao/configuracoes/vinculos");
  revalidatePath("/gestao", "layout");

  return { ok: true, vinculos };
}
