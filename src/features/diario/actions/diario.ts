"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  corpoDaAuditoria,
  gravarComAuditoria,
} from "@/core/auditoria/registrar";
import { exigirPermissao } from "@/core/auth/guards";
import { getAdminDb } from "@/core/firebase/admin";
import {
  aulaSchema,
  COLECOES,
  dataSchema,
  diarioDeClasseSchema,
  trimestreSchema,
  type Alocacao,
  type Aula,
  type DiarioDeClasse,
  type Trimestre,
} from "@/core/modelo";
import {
  definirPresenca,
  idDoDiario,
  ordenarAulas,
  proximoNumero,
  verificarDataRepetida,
} from "@/core/escola/aulas";
import { obterAlocacao } from "@/core/escola/alocacoes.server";

/**
 * Escrita do diário de classe.
 *
 * O professor registra aula, conteúdo e chamada das turmas dele. A
 * verificação de escopo é feita aqui: o Admin SDK ignora as Security Rules,
 * e o diário de outra turma contém falta e nome de aluno.
 */

export interface ResultadoDoDiario {
  ok: boolean;
  erro?: string;
}

const contextoSchema = z.object({
  alocacaoId: z.string().min(1),
  trimestre: trimestreSchema,
});

const novaAulaSchema = contextoSchema.extend({
  data: dataSchema,
  conteudo: z.string().trim(),
  semAula: z
    .enum(["ferias", "recesso", "ponte", "feriado"])
    .nullable()
    .default(null),
});

export type NovaAula = z.infer<typeof novaAulaSchema>;

export async function registrarAula(
  dados: NovaAula,
): Promise<ResultadoDoDiario> {
  const entrada = novaAulaSchema.safeParse(dados);
  if (!entrada.success) {
    return { ok: false, erro: entrada.error.issues[0]?.message };
  }

  const contexto = await abrir(entrada.data.alocacaoId, entrada.data.trimestre);
  if ("erro" in contexto) return { ok: false, erro: contexto.erro };

  const { sessao, alocacao, diario, referencia } = contexto;
  const aulas = diario?.aulas ?? [];

  const repetida = verificarDataRepetida(aulas, entrada.data.data);
  if (!repetida.ok) return { ok: false, erro: repetida.erro };

  const nova = aulaSchema.safeParse({
    numero: proximoNumero(aulas),
    data: entrada.data.data,
    conteudo: entrada.data.conteudo || null,
    semAula: entrada.data.semAula,
    presencas: {},
  });

  if (!nova.success) {
    return { ok: false, erro: nova.error.issues[0]?.message };
  }

  await gravar(
    referencia,
    diario,
    alocacao,
    entrada.data.trimestre,
    ordenarAulas([...aulas, nova.data]),
    sessao,
  );

  revalidar(entrada.data.alocacaoId, entrada.data.trimestre);

  return { ok: true };
}

const conteudoSchema = contextoSchema.extend({
  numero: z.number().int().positive(),
  conteudo: z.string().trim(),
});

export async function registrarConteudo(
  dados: z.infer<typeof conteudoSchema>,
): Promise<ResultadoDoDiario> {
  const entrada = conteudoSchema.safeParse(dados);
  if (!entrada.success) {
    return { ok: false, erro: entrada.error.issues[0]?.message };
  }

  const contexto = await abrir(entrada.data.alocacaoId, entrada.data.trimestre);
  if ("erro" in contexto) return { ok: false, erro: contexto.erro };

  const { sessao, alocacao, diario, referencia } = contexto;
  if (!diario) return { ok: false, erro: "Registre a aula primeiro." };

  const aulas = diario.aulas.map((aula) =>
    aula.numero === entrada.data.numero
      ? { ...aula, conteudo: entrada.data.conteudo || null }
      : aula,
  );

  await gravar(
    referencia,
    diario,
    alocacao,
    entrada.data.trimestre,
    aulas,
    sessao,
  );
  revalidar(entrada.data.alocacaoId, entrada.data.trimestre);

  return { ok: true };
}

const chamadaSchema = contextoSchema.extend({
  numero: z.number().int().positive(),
  /** Matrículas que faltaram. Quem não está aqui esteve presente. */
  faltas: z.array(z.string()),
});

export async function registrarChamadaDaAula(
  dados: z.infer<typeof chamadaSchema>,
): Promise<ResultadoDoDiario> {
  const entrada = chamadaSchema.safeParse(dados);
  if (!entrada.success) {
    return { ok: false, erro: entrada.error.issues[0]?.message };
  }

  const contexto = await abrir(entrada.data.alocacaoId, entrada.data.trimestre);
  if ("erro" in contexto) return { ok: false, erro: contexto.erro };

  const { sessao, alocacao, diario, referencia } = contexto;
  if (!diario) return { ok: false, erro: "Registre a aula primeiro." };

  const faltas = new Set(entrada.data.faltas);

  const aulas = diario.aulas.map((aula) => {
    if (aula.numero !== entrada.data.numero) return aula;

    // Recompõe as presenças do zero: enviar a lista completa de faltas
    // evita o estado intermediário em que remover uma falta na tela não
    // chega ao banco.
    let atualizada: Aula = { ...aula, presencas: {} };
    for (const matricula of faltas) {
      atualizada = definirPresenca(atualizada, matricula, false);
    }

    return atualizada;
  });

  await gravar(
    referencia,
    diario,
    alocacao,
    entrada.data.trimestre,
    aulas,
    sessao,
  );
  revalidar(entrada.data.alocacaoId, entrada.data.trimestre);

  return { ok: true };
}

const remocaoSchema = contextoSchema.extend({
  numero: z.number().int().positive(),
});

export async function removerAula(
  dados: z.infer<typeof remocaoSchema>,
): Promise<ResultadoDoDiario> {
  const entrada = remocaoSchema.safeParse(dados);
  if (!entrada.success) {
    return { ok: false, erro: entrada.error.issues[0]?.message };
  }

  const contexto = await abrir(entrada.data.alocacaoId, entrada.data.trimestre);
  if ("erro" in contexto) return { ok: false, erro: contexto.erro };

  const { sessao, alocacao, diario, referencia } = contexto;
  if (!diario) return { ok: false, erro: "Diário não encontrado." };

  const aulas = diario.aulas.filter(
    (aula) => aula.numero !== entrada.data.numero,
  );

  await gravar(
    referencia,
    diario,
    alocacao,
    entrada.data.trimestre,
    aulas,
    sessao,
  );
  revalidar(entrada.data.alocacaoId, entrada.data.trimestre);

  return { ok: true };
}

export interface ResultadoDeApagar extends ResultadoDoDiario {
  /** Quantas aulas foram apagadas, para a tela dizer o que se perdeu. */
  aulas?: number;
}

/**
 * Apaga o diário inteiro de um trimestre.
 *
 * Existe porque `removerAula` tira uma por vez, e um diário aberto por
 * engano — turma errada, trimestre errado, massa de teste — pode ter
 * dezenas. Vinte cliques para desfazer um engano é como o engano fica.
 *
 * **Não há trava de "só se estiver vazio"**, como nas turmas e nas
 * disciplinas, e a diferença é real: lá a trava protege o que *outros*
 * documentos apontam, e apagar deixaria notas e boletins órfãos. Aqui
 * nada aponta para o diário — ele é folha. O que se perde é o conteúdo
 * dele próprio, e isso é decisão de quem o escreveu, não do sistema.
 *
 * Por isso a tela diz **quantas aulas** vão junto antes de perguntar: o
 * custo precisa estar na frente de quem clica, já que não há volta.
 *
 * O escopo é o mesmo das outras ações: o professor só alcança as turmas
 * dele, porque o Admin SDK ignora as Security Rules e o diário de outra
 * turma tem falta e nome de aluno.
 */
export async function apagarDiario(
  dados: z.infer<typeof contextoSchema>,
): Promise<ResultadoDeApagar> {
  const entrada = contextoSchema.safeParse(dados);
  if (!entrada.success) {
    return { ok: false, erro: entrada.error.issues[0]?.message };
  }

  const contexto = await abrir(entrada.data.alocacaoId, entrada.data.trimestre);
  if ("erro" in contexto) return { ok: false, erro: contexto.erro };

  const { sessao, diario, referencia } = contexto;
  if (!diario) return { ok: false, erro: "Diário não encontrado." };

  const aulas = diario.aulas.length;

  /*
    `gravarComAuditoria` grava com merge — ela não apaga. Aqui o documento
    some e a trilha vai à parte, como nas outras ações de apagar: o
    registro de quem apagou e quantas aulas havia fica, e é ele que
    responde meses depois.
  */
  const lote = getAdminDb().batch();

  lote.delete(referencia);

  lote.set(
    getAdminDb().collection(COLECOES.auditoria).doc(),
    corpoDaAuditoria({
      colecao: COLECOES.diarioClasse,
      documentoId: referencia.id,
      acao: "removeu",
      alteracoes: {
        aulas: { de: aulas, para: 0 },
        turma: { de: diario.turmaCodigo ?? diario.turmaId, para: null },
        disciplina: { de: diario.disciplinaNome ?? diario.disciplinaId, para: null },
      },
      autor: sessao,
      em: new Date().toISOString(),
    }),
  );

  await lote.commit();

  revalidar(entrada.data.alocacaoId, entrada.data.trimestre);

  return { ok: true, aulas };
}

/** Carrega o contexto e verifica o escopo — usado por todas as ações. */
async function abrir(alocacaoId: string, trimestre: Trimestre) {
  const sessao = await exigirPermissao("notas", "lancar");
  const db = getAdminDb();

  const alocacao = await obterAlocacao(sessao, alocacaoId);

  // `obterAlocacao` devolve null tanto para alocação inexistente quanto para
  // a de outro professor, e a mensagem aqui é a mesma nos dois casos: dizer
  // "existe, mas não é sua" já entregaria que a turma tem aquela disciplina.
  if (!alocacao) {
    return { erro: "Alocação não encontrada." as const };
  }

  const referencia = db
    .collection(COLECOES.diarioClasse)
    .doc(idDoDiario(alocacaoId, trimestre));

  const doc = await referencia.get();

  return {
    sessao,
    alocacao,
    referencia,
    diario: doc.exists ? (doc.data() as DiarioDeClasse) : null,
  };
}

async function gravar(
  referencia: FirebaseFirestore.DocumentReference,
  anterior: DiarioDeClasse | null,
  alocacao: Alocacao,
  trimestre: Trimestre,
  aulas: Aula[],
  sessao: Awaited<ReturnType<typeof exigirPermissao>>,
) {
  const diario = diarioDeClasseSchema.safeParse({
    anoLetivo: alocacao.anoLetivo,
    trimestre,
    alocacaoId: referencia.id.replace(/-t\d$/, ""),
    professorId: alocacao.professorId,
    professorNome: alocacao.professorNome,
    turmaId: alocacao.turmaId,
    turmaCodigo: alocacao.turmaCodigo,
    disciplinaId: alocacao.disciplinaId,
    disciplinaNome: alocacao.disciplinaNome,
    aulas,
    avaliacoesDeTrabalho: anterior?.avaliacoesDeTrabalho ?? [],
    origem: "portal",
  });

  if (!diario.success) throw new Error(diario.error.issues[0]?.message);

  await gravarComAuditoria({
    colecao: COLECOES.diarioClasse,
    documentoId: referencia.id,
    antes: anterior,
    depois: diario.data,
    autor: sessao,
  });
}

function revalidar(alocacaoId: string, trimestre: Trimestre) {
  revalidatePath("/gestao/diario");
  revalidatePath(`/gestao/diario/${alocacaoId}`);
  void trimestre;
}
