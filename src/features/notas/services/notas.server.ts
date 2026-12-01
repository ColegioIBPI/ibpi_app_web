import "server-only";

import {
  COLECOES,
  idDoBoletimManual,
  type Alocacao,
  type Boletim,
  type BoletimManual,
  type Matricula,
  type DiarioDeClasse,
  type Disciplina,
  type FrequenciaDiaria,
  type Nota,
  type SituacaoDePresenca,
  type Trimestre,
} from "@/core/modelo";
import type { SessionUser } from "@/core/auth/session";
import {
  alunosDaTurma,
  obterAlocacao,
  type AlunoDaTurma,
} from "@/core/escola/alocacoes.server";
import { faltasNaDisciplina, idDoDiario } from "@/core/escola/aulas";
import { contar, percentualDePresenca } from "@/core/escola/frequencia";
import { regimeDoCurso } from "@/core/escola/regime";
import { getAdminDb } from "@/core/firebase/admin";
import { isEquipe } from "@/core/auth/roles";
import {
  idDaMatriculaDoAno,
  turmaDoAno,
} from "@/features/alunos/domain/matricula-do-ano";
import { obterAlunoVisivel } from "@/features/alunos/services/alunos.server";
import { boletimQueVale } from "@/features/notas/domain/boletim-manual";
import { somenteLiberadas } from "@/features/notas/domain/liberacao";
import { rotuloDoCurso } from "@/features/cursos/domain/curso";
import { listarCursos } from "@/features/cursos/services/cursos.server";
import {
  montarBoletim,
  type BoletimMontado,
  type DisciplinaDaGrade,
} from "@/features/notas/domain/boletim";

/**
 * Leitura de notas e boletim.
 *
 * O escopo é aplicado aqui, porque o Admin SDK ignora as Security Rules:
 * o professor lança só nas disciplinas em que está alocado, e o boletim
 * segue o mesmo escopo de aluno do resto do sistema.
 */

export interface ContextoDeLancamento {
  alocacao: Alocacao;
  alunos: AlunoDaTurma[];
  notas: Nota[];
  /** Faltas contadas no diário de classe, por matrícula. */
  faltasDoDiario: Record<string, number>;
}

/**
 * O que a tela de lançamento precisa, se a pessoa puder abrir a alocação.
 *
 * `null` tanto para alocação inexistente quanto para a de outro professor —
 * quem chama responde 404 nos dois casos.
 */
export async function contextoDeLancamento(
  sessao: SessionUser,
  alocacaoId: string,
  trimestre: Trimestre,
): Promise<ContextoDeLancamento | null> {
  const alocacao = await obterAlocacao(sessao, alocacaoId);
  if (!alocacao) return null;

  const db = getAdminDb();

  const [alunos, notasDocs, diarioDoc] = await Promise.all([
    alunosDaTurma(alocacao.turmaId),
    db
      .collection(COLECOES.notas)
      .where("anoLetivo", "==", alocacao.anoLetivo)
      .where("trimestre", "==", trimestre)
      .where("turmaId", "==", alocacao.turmaId)
      .where("disciplinaId", "==", alocacao.disciplinaId)
      .get(),
    db
      .collection(COLECOES.diarioClasse)
      .doc(idDoDiario(alocacaoId, trimestre))
      .get(),
  ]);

  const aulas = diarioDoc.exists
    ? ((diarioDoc.data() as DiarioDeClasse).aulas ?? [])
    : [];

  const faltasDoDiario: Record<string, number> = {};
  for (const aluno of alunos) {
    faltasDoDiario[aluno.matricula] = faltasNaDisciplina(aulas, aluno.matricula);
  }

  return {
    alocacao,
    alunos,
    notas: notasDocs.docs.map((doc) => doc.data() as Nota),
    faltasDoDiario,
  };
}

export interface BoletimDoAluno extends BoletimMontado {
  matricula: string;
  nome: string;
  turmaCodigo: string | null;
  segmentoRotulo: string | null;
  /** O código do curso, para achar o critério de avaliação que vale. */
  cursoCodigo: string | null;
  serie: string | null;
  dataMatricula: string | null;
  anoLetivo: number;
  percentualDeFrequencia: number | null;
  documento: Boletim | null;
  /** Quais trimestres a família já pode ver. Vazio = nenhum. */
  liberacoes: Boletim["liberacoes"];
  /**
   * O boletim 2, quando existe.
   *
   * A equipe recebe sempre — é ela que confere os dois. A família só
   * recebe quando ele é o oficial, e aí é o único que chega: mandar os
   * dois e esconder um na tela entregaria o outro na resposta da rede.
   */
  manual: BoletimManual | null;
  /** Qual dos dois vale para quem está olhando. */
  oficial: "calculado" | "manual";
}

/**
 * Boletim de um aluno, montado a partir das notas.
 *
 * `null` quando a sessão não tem direito de ver aquele aluno — o mesmo
 * escopo da listagem de alunos, aplicado pelo mesmo serviço.
 */
export async function boletimDoAluno(
  sessao: SessionUser,
  matricula: string,
  anoLetivo: number,
): Promise<BoletimDoAluno | null> {
  const aluno = await obterAlunoVisivel(sessao, matricula);
  if (!aluno) return null;

  const db = getAdminDb();

  const [notasDocs, boletimDoc, manualDoc, percentual, matriculaDoAnoDoc] =
    await Promise.all([
      db
        .collection(COLECOES.notas)
        .where("matricula", "==", matricula)
        .where("anoLetivo", "==", anoLetivo)
        .get(),
      db
        .collection(COLECOES.boletins)
        .doc(idDoBoletim(anoLetivo, matricula))
        .get(),
      db
        .collection(COLECOES.boletinsManuais)
        .doc(idDoBoletimManual(anoLetivo, matricula))
        .get(),
      frequenciaGeral(matricula),
      db
        .collection(COLECOES.matriculas)
        .doc(idDaMatriculaDoAno(anoLetivo, matricula))
        .get(),
    ]);

  /*
    A turma **daquele ano**, não a de hoje.

    O cadastro do aluno guarda uma turma só, a atual. Depois da virada de
    ano, montar o boletim de 2026 com ela procuraria alocações de uma
    turma de 2027 dentro de 2026 — não acha nenhuma, e o boletim sai sem
    coluna nenhuma, sem erro na tela. Ver `domain/matricula-do-ano.ts`.
  */
  const doAno = turmaDoAno(
    matriculaDoAnoDoc.exists ? (matriculaDoAnoDoc.data() as Matricula) : null,
    aluno,
  );

  const grade = await gradeDaTurma(doAno.turmaId, anoLetivo);

  const documento = boletimDoc.exists ? (boletimDoc.data() as Boletim) : null;

  const manualGravado = manualDoc.exists
    ? (manualDoc.data() as BoletimManual)
    : null;

  const oficial = boletimQueVale(manualGravado);

  // A família recebe o boletim 2 só quando ele é o oficial.
  const manual =
    isEquipe(sessao.role) || oficial === "manual" ? manualGravado : null;

  /**
   * A família recebe só os trimestres liberados.
   *
   * O recorte é nas **notas**, antes de montar: deixar passar e esconder na
   * tela entregaria o boletim inteiro na resposta da rede. A equipe vê tudo
   * — é ela que lança e que decide o dia da liberação.
   */
  const todas = notasDocs.docs.map((doc) => doc.data() as Nota);
  const regime = regimeDoCurso(aluno.segmento ?? null, anoLetivo);

  const notas = isEquipe(sessao.role)
    ? todas
    : somenteLiberadas(todas, documento, regime);

  return {
    matricula,
    nome: aluno.nome,
    // Identificação do boletim também é a do ano: a segunda via de 2026
    // precisa dizer EM2A mesmo com o aluno já na EM3A.
    turmaCodigo: doAno.turmaCodigo,
    // `rotuloDoCurso`, e não o objeto indexado: curso novo devolvia
    // `undefined` e o boletim imprimia o campo em branco.
    segmentoRotulo: aluno.segmento
      ? rotuloDoCurso(aluno.segmento, await listarCursos())
      : null,
    cursoCodigo: aluno.segmento ?? null,
    serie: doAno.serie,
    dataMatricula: aluno.dataMatricula ?? null,
    anoLetivo,
    percentualDeFrequencia: percentual,
    documento,
    liberacoes: documento?.liberacoes ?? {},
    manual,
    oficial,
    ...montarBoletim({
      notas,
      recuperacoes: documento?.recuperacoes ?? {},
      dependencias: documento?.dependencias ?? [],
      percentualDeFrequencia: percentual,
      // O regime vem do curso do aluno: o EJA tem 2 bimestres de 1 nota.
      regime,
      grade,
    }),
  };
}

/**
 * Disciplinas da grade da turma, vindas das alocações.
 *
 * O boletim impresso lista a grade inteira, com as células em branco para
 * quem ainda não tem nota — Educação Física aparece lá assim. Montar só a
 * partir das notas faria a disciplina sumir do boletim até alguém lançar a
 * primeira.
 */
async function gradeDaTurma(
  turmaId: string | null,
  anoLetivo: number,
): Promise<DisciplinaDaGrade[]> {
  if (!turmaId) return [];

  const docs = await getAdminDb()
    .collection(COLECOES.alocacoes)
    .where("turmaId", "==", turmaId)
    .where("anoLetivo", "==", anoLetivo)
    .get();

  // A alocação não guarda a posição no boletim: ela é do cadastro da
  // disciplina, e muda sem que as alocações precisem ser reescritas.
  const cadastro = await getAdminDb().collection(COLECOES.disciplinas).get();
  const ordens = new Map(
    cadastro.docs.map((doc) => [
      doc.id,
      (doc.data() as Disciplina).ordem ?? null,
    ]),
  );

  const porDisciplina = new Map<string, DisciplinaDaGrade>();

  for (const doc of docs.docs) {
    const alocacao = doc.data() as Alocacao;
    if (alocacao.ativa === false) continue;

    porDisciplina.set(alocacao.disciplinaId, {
      disciplinaId: alocacao.disciplinaId,
      disciplinaNome: alocacao.disciplinaNome ?? alocacao.disciplinaId,
      ordem: ordens.get(alocacao.disciplinaId) ?? null,
    });
  }

  return [...porDisciplina.values()];
}

/** Id do boletim: um por aluno por ano letivo. */
export function idDoBoletim(anoLetivo: number, matricula: string): string {
  return `${anoLetivo}-${matricula}`;
}

/**
 * Frequência geral do aluno no ano, do registro diário da secretaria.
 *
 * É ela que decide a reprovação por falta, porque o limite de 25% é da
 * carga horária total — não da disciplina. A falta por disciplina, contada
 * no diário do professor, aparece no boletim como informação.
 */
export async function frequenciaGeral(
  matricula: string,
): Promise<number | null> {
  const docs = await getAdminDb()
    .collection(COLECOES.frequenciaDiaria)
    .where("matricula", "==", matricula)
    .get();

  return percentualDePresenca(
    contar(
      docs.docs.map(
        (doc) => (doc.data() as FrequenciaDiaria).situacao as SituacaoDePresenca,
      ),
    ),
  );
}
