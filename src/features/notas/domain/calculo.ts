import { FREQUENCIA_MINIMA } from "@/core/escola/frequencia";
import type { RegimeDeAvaliacao } from "@/core/escola/regime";
import type {
  AvaliacoesDoTrimestre,
  Dependencia,
  SituacaoFinal,
} from "@/core/modelo";

/**
 * Cálculo de notas, média e situação.
 *
 * É a conta que reprova ou aprova um aluno, então mora aqui, pura, longe da
 * tela e do banco. As regras foram confirmadas com a direção (README, seção
 * 5.6):
 *
 *   média do trimestre = (Projeto + Tarefas + AV) ÷ 3
 *   média anual        = média dos três trimestres
 *   aprovado           = média ≥ mínima do ano **e** frequência ≥ 75%
 *   recuperação        = só no fim do ano, para média anual abaixo dela
 *   média final        = (média anual + recuperação) ÷ 2
 *
 * A média que aprova **depende do ano letivo**: o critério de 2027 subiu a
 * aprovação direta para 6,0. Ver `mediaParaAprovacaoDireta`.
 */

/*
  As médias e o regime moram em `core/escola/`: o cadastro de critérios
  precisa deles para a tela nascer com o que o sistema de fato aplica, e
  `core/modelo` não pode importar de uma feature. Re-exportados aqui
  porque é daqui que o boletim os usa.
*/
export {
  ANO_DA_MEDIA_SEIS,
  MEDIA_APOS_RECUPERACAO,
  mediaParaAprovacaoDireta,
} from "@/core/escola/aprovacao";
export { regimeDoCurso, regimePadrao } from "@/core/escola/regime";
export type { RegimeDeAvaliacao } from "@/core/escola/regime";

/**
 * Casas decimais do boletim.
 *
 * **Duas**, como no boletim que o colégio emite: lá, Projeto 7,83 + Tarefas
 * 10,00 + AV 7,60 dão média 8,48 — e não 8,5.
 */
const CASAS = 2;

/**
 * Arredonda para duas casas, como o boletim mostra.
 *
 * O arredondamento acontece **antes** da comparação com a média mínima. Um
 * boletim que estampa "5,00" e diz "reprovado" — porque internamente era
 * 4,996 — é indefensável diante da família. O número que decide precisa ser
 * o número que aparece.
 */
export function arredondar(valor: number): number {
  const fator = 10 ** CASAS;

  return Math.round(valor * fator) / fator;
}

/**
 * Média de um período, pelas avaliações do regime.
 *
 * `null` enquanto faltar **qualquer** uma delas. Dividir pelo total com uma
 * nota ausente trataria o que não foi lançado como zero, e um aluno com
 * Projeto 10 e PL 10 apareceria com média 6,7 antes da AV — número que
 * assusta a família e não significa nada.
 *
 * No EJA o regime tem uma avaliação só, e a média do bimestre é essa nota.
 * Cai na mesma conta: soma de uma parcela dividida por um.
 */
export function mediaDoPeriodo(
  avaliacoes: AvaliacoesDoTrimestre | undefined,
  regime: RegimeDeAvaliacao,
): number | null {
  if (!avaliacoes) return null;

  const notas = regime.avaliacoes.map((campo) => avaliacoes[campo]);
  if (notas.some((nota) => nota === null || nota === undefined)) return null;

  const soma = notas.reduce<number>((total, nota) => total + (nota ?? 0), 0);

  return arredondar(soma / notas.length);
}

/**
 * Média de fechamento: a média dos períodos do regime.
 *
 * Três trimestres no regular, dois bimestres no EJA — onde o colégio a
 * chama de **semestral**, embora a conta seja a mesma.
 *
 * `null` enquanto algum período estiver incompleto, pelo mesmo motivo da
 * média do período. O boletim mostra os períodos fechados e deixa esta em
 * branco até o ano terminar.
 */
export function mediaAnual(
  mediasPorTrimestre: Readonly<Record<string, number | null>>,
  regime: RegimeDeAvaliacao,
): number | null {
  const medias = regime.periodos.map(
    (t) => mediasPorTrimestre[String(t)] ?? null,
  );
  if (medias.some((media) => media === null)) return null;

  const soma = medias.reduce<number>((total, media) => total + (media ?? 0), 0);

  return arredondar(soma / medias.length);
}

/**
 * Média **parcial**: dos trimestres já fechados.
 *
 * É o número que o boletim do colégio estampa na coluna TOTAL ao longo do
 * ano — com só o 1º trimestre lançado, lá aparece a média dele. Serve para
 * a família acompanhar; **não decide nada**.
 *
 * Quem decide aprovação é `mediaAnual`, que só existe com todos os
 * períodos do regime fechados. Separar as duas evita o pior engano possível aqui:
 * marcar um aluno como reprovado em março.
 */
export function mediaParcial(
  mediasPorTrimestre: Readonly<Record<string, number | null>>,
  regime: RegimeDeAvaliacao,
): number | null {
  const fechadas = regime.periodos
    .map((t) => mediasPorTrimestre[String(t)] ?? null)
    .filter((media): media is number => media !== null);

  if (fechadas.length === 0) return null;

  const soma = fechadas.reduce((total, media) => total + media, 0);

  return arredondar(soma / fechadas.length);
}

/** A média anual manda o aluno para a recuperação final? */
export function precisaDeRecuperacao(
  media: number | null,
  regime: RegimeDeAvaliacao,
): boolean {
  return media !== null && media < regime.mediaParaAprovar;
}

/**
 * Média final após a recuperação: `(média anual + recuperação) ÷ 2`.
 *
 * Confirmado com a direção: a nota da recuperação **entra numa nova média**,
 * não substitui a anual. `null` quando não houve recuperação — aí a média
 * final é a própria média anual, e quem chama decide.
 */
export function mediaFinal(
  anual: number | null,
  recuperacao: number | null,
): number | null {
  if (anual === null) return null;
  if (recuperacao === null) return anual;

  return arredondar((anual + recuperacao) / 2);
}

export interface EntradaDeSituacao {
  mediaAnual: number | null;
  recuperacao: number | null;
  /** Frequência geral do aluno no ano, de 0 a 1. */
  percentualDeFrequencia: number | null;
  /** Decide as médias que aprovam e quantos períodos o ano tem. */
  regime: RegimeDeAvaliacao;
}

/**
 * Situação do aluno numa disciplina.
 *
 * A frequência avaliada é a **geral do aluno no ano**, e não a da
 * disciplina: o limite de 25% é da carga horária total, então quem passa
 * dele reprova em tudo — é o que a lei determina e o que o colégio aplica.
 * A falta por disciplina continua no boletim, como informação para a
 * família e para o professor.
 *
 * Enquanto a média anual não fecha, a situação é `cursando`: o ano ainda
 * não acabou e nada foi decidido.
 */
export function situacaoDaDisciplina({
  mediaAnual: anual,
  recuperacao,
  percentualDeFrequencia,
  regime,
}: EntradaDeSituacao): SituacaoFinal {
  if (anual === null) return "cursando";

  if (
    percentualDeFrequencia !== null &&
    percentualDeFrequencia < FREQUENCIA_MINIMA
  ) {
    return "reprovado-por-falta";
  }

  if (anual >= regime.mediaParaAprovar) return "aprovado";

  // Média abaixo da mínima e recuperação ainda não lançada: o aluno está
  // em recuperação, não reprovado. A diferença importa — é o que a
  // secretaria usa para convocar as provas finais.
  if (recuperacao === null) return "recuperacao";

  const final = mediaFinal(anual, recuperacao);

  /*
    Aqui o limite é o da recuperação (5,0), e não o da aprovação direta.
    Usar 6,0 nos dois pontos reprovaria quem o critério aprova: a
    recuperação existe justamente para quem ficou abaixo de 6,0.
  */
  return final !== null && final >= regime.mediaAposRecuperacao
    ? "aprovado"
    : "reprovado";
}

/**
 * Situação do aluno no ano, a partir das disciplinas.
 *
 * Uma reprovação basta para reprovar o ano; uma recuperação pendente
 * segura o resultado. Enquanto houver disciplina em curso, o ano está em
 * curso.
 */
export function situacaoDoAno(
  situacoes: readonly SituacaoFinal[],
): SituacaoFinal {
  if (situacoes.length === 0) return "cursando";
  if (situacoes.includes("reprovado-por-falta")) return "reprovado-por-falta";
  if (situacoes.includes("cursando")) return "cursando";
  if (situacoes.includes("recuperacao")) return "recuperacao";
  if (situacoes.includes("reprovado")) return "reprovado";

  return "aprovado";
}

/**
 * Dependência e reclassificação, que no boletim usam cálculo próprio:
 * `TOTAL = P1 + P2` e `MÉDIA = TOTAL ÷ 2`, com a mesma recuperação das
 * disciplinas regulares.
 */
export function calcularDependencia(
  dependencia: Pick<Dependencia, "p1" | "p2" | "recuperacao">,
  /**
   * O ano em que a dependência é **cursada**, e não o de origem da
   * disciplina: as provas são feitas agora, sob o critério de agora. É a
   * mesma lógica de quem repete o ano e passa a ser avaliado pela regra
   * vigente, não pela do ano em que ficou para trás.
   */
  regime: RegimeDeAvaliacao,
): Pick<Dependencia, "total" | "media" | "situacao"> {
  const { p1, p2, recuperacao } = dependencia;

  if (p1 === null || p2 === null) {
    return { total: null, media: null, situacao: "cursando" };
  }

  const total = arredondar(p1 + p2);
  const media = arredondar(total / 2);

  return {
    total,
    media,
    situacao: situacaoDaDisciplina({
      mediaAnual: media,
      recuperacao,
      // A dependência é de um ano já encerrado; a frequência daquele ano não
      // é reavaliada aqui.
      percentualDeFrequencia: null,
      regime,
    }),
  };
}

export interface LinhaCalculada {
  mediasPorTrimestre: Record<string, number | null>;
  mediaAnual: number | null;
  /** Média dos trimestres já fechados — o TOTAL do boletim impresso. */
  mediaParcial: number | null;
  mediaFinal: number | null;
  situacao: SituacaoFinal;
}

/** Fecha uma linha do boletim a partir das avaliações lançadas. */
export function calcularLinha(
  trimestres: Readonly<Record<string, AvaliacoesDoTrimestre>>,
  recuperacao: number | null,
  percentualDeFrequencia: number | null,
  regime: RegimeDeAvaliacao,
): LinhaCalculada {
  const mediasPorTrimestre: Record<string, number | null> = {};

  for (const periodo of regime.periodos) {
    mediasPorTrimestre[String(periodo)] = mediaDoPeriodo(
      trimestres[String(periodo)],
      regime,
    );
  }

  const anual = mediaAnual(mediasPorTrimestre, regime);

  return {
    mediasPorTrimestre,
    mediaAnual: anual,
    mediaParcial: mediaParcial(mediasPorTrimestre, regime),
    mediaFinal: mediaFinal(anual, recuperacao),
    situacao: situacaoDaDisciplina({
      mediaAnual: anual,
      recuperacao,
      percentualDeFrequencia,
      regime,
    }),
  };
}
