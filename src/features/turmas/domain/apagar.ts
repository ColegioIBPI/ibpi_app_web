import { COLECOES, type Colecao } from "@/core/modelo";

/**
 * Quando uma turma ou uma disciplina pode ser apagada.
 *
 * O colégio não apaga histórico: aluno sai por data de exclusão, e o que
 * se viveu num ano fica naquele ano. Mas uma turma **recém-criada com o
 * código errado** não é histórico — é engano, e o código faz parte do id
 * (`2027-EM1A`), então corrigir o nome é necessariamente criar outra e
 * apagar a errada. Sem isso o engano fica para sempre na lista, e quem
 * monta o ano seguinte não sabe qual das duas é a boa.
 *
 * A regra é simples: **só some turma que não tem nada dentro.** Qualquer
 * sinal de vida — uma matrícula, um aluno no cadastro apontando para ela,
 * uma nota, uma chamada — e a resposta é não, com o motivo dito por
 * extenso.
 */

export interface DependenciaDaTurma {
  colecao: Colecao;
  quantos: number;
}

/**
 * O que some **junto** com a turma, em vez de impedi-la de sumir.
 *
 * Vínculo é "este professor dá esta matéria nesta turma": sem a turma ele
 * não quer dizer nada, e não é registro de nada que aconteceu. Impedir por
 * causa dele tornaria a regra inútil na prática — a cópia de estrutura
 * cria turma e vínculo no mesmo ato, e nenhuma turma copiada por engano
 * poderia ser desfeita.
 */
export const SOMEM_COM_A_TURMA: readonly Colecao[] = [COLECOES.alocacoes];

/**
 * O que some junto com a **disciplina**, pela mesma razão.
 *
 * O vínculo cita as duas pontas; sem a disciplina ele diz que um professor
 * dá uma matéria que não existe. A grade da turma simplesmente encolhe,
 * que é o que se quer ao tirar uma matéria do currículo.
 */
export const SOMEM_COM_A_DISCIPLINA: readonly Colecao[] = [COLECOES.alocacoes];

/**
 * O que nunca conta como uso, em nenhuma das duas.
 *
 * A auditoria registra quem mexeu em quê: ela cita a disciplina
 * justamente porque alguém a criou ou editou. Contá-la impediria apagar
 * qualquer coisa que já tenha sido salva uma vez — ou seja, tudo — e a
 * frase diria "a disciplina tem 11 em auditoria", que não quer dizer nada
 * para quem está na tela.
 *
 * O registro **continua existindo** depois do apagar, e é essa a
 * intenção: é como se sabe, meses depois, que aquela matéria existiu e
 * quem a removeu.
 */
export const NAO_CONTAM: readonly Colecao[] = [COLECOES.auditoria];

/** Singular e plural, para a frase sair legível em vez de técnica. */
const ROTULOS: Partial<Record<Colecao, readonly [string, string]>> = {
  [COLECOES.matriculas]: ["matrícula", "matrículas"],
  [COLECOES.alunos]: ["aluno", "alunos"],
  [COLECOES.notas]: ["nota", "notas"],
  [COLECOES.frequenciaDiaria]: ["chamada", "chamadas"],
  [COLECOES.diarioClasse]: ["aula no diário", "aulas no diário"],
  [COLECOES.boletins]: ["boletim", "boletins"],
  [COLECOES.boletinsManuais]: ["boletim manual", "boletins manuais"],
  [COLECOES.ocorrencias]: ["ocorrência", "ocorrências"],
  [COLECOES.avisos]: ["aviso", "avisos"],
  [COLECOES.solicitacoes]: ["solicitação", "solicitações"],
  [COLECOES.cobrancas]: ["cobrança", "cobranças"],
  [COLECOES.diasDeAula]: ["dia de aula", "dias de aula"],
  [COLECOES.turmas]: ["turma", "turmas"],
};

export function rotuloDaDependencia({
  colecao,
  quantos,
}: DependenciaDaTurma): string {
  const rotulo = ROTULOS[colecao];

  // Coleção sem rótulo é coleção criada depois desta lista. Dizer o nome
  // técnico é feio, mas é melhor que omitir a dependência da frase.
  if (!rotulo) return `${quantos} em ${colecao}`;

  return `${quantos} ${quantos === 1 ? rotulo[0] : rotulo[1]}`;
}

/** `a, b e c` — a vírgula do português, com "e" antes do último. */
export function listaEmTexto(itens: readonly string[]): string {
  if (itens.length <= 1) return itens[0] ?? "";

  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

/**
 * Por que isto não pode ser apagado, ou `null` se puder.
 *
 * Devolve a frase pronta, e não um booleano: quem recusa tem de dizer o
 * que encontrou. "Não é possível apagar" manda a pessoa adivinhar se o
 * problema é permissão, um aluno esquecido ou uma nota lançada.
 */
/**
 * O documento cita esta disciplina, em qualquer profundidade?
 *
 * Uma nota guarda `disciplinaId` no topo, onde uma consulta do Firestore
 * alcança. O boletim guarda uma linha por disciplina em `disciplinas[]`, e
 * as dependências vivem em `dependencias[]` — e **nenhuma consulta enxerga
 * lá dentro**. Perguntar só pelos campos do topo responderia "não há nada"
 * para uma disciplina que está em sessenta boletins, e apagá-la deixaria
 * cada um com uma linha apontando para uma matéria que não existe.
 */
export function citaDisciplina(valor: unknown, id: string): boolean {
  if (Array.isArray(valor)) {
    return valor.some((item) => citaDisciplina(item, id));
  }

  if (valor && typeof valor === "object") {
    return Object.entries(valor as Record<string, unknown>).some(
      ([chave, dentro]) =>
        (chave === "disciplinaId" && dentro === id) ||
        citaDisciplina(dentro, id),
    );
  }

  return false;
}

export function motivoParaNaoApagar(
  dependencias: readonly DependenciaDaTurma[],
  /** O que some junto, e por isso não impede. */
  somemJunto: readonly Colecao[] = SOMEM_COM_A_TURMA,
  /** Como a frase começa: "A turma tem…", "A disciplina tem…". */
  sujeito = "A turma",
): string | null {
  const presentes = dependencias
    .filter((item) => item.quantos > 0)
    .filter((item) => !somemJunto.includes(item.colecao))
    .filter((item) => !NAO_CONTAM.includes(item.colecao));

  if (presentes.length === 0) return null;

  return `${sujeito} tem ${listaEmTexto(presentes.map(rotuloDaDependencia))}.`;
}
