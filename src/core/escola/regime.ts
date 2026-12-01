import { mediaParaAprovacaoDireta, MEDIA_APOS_RECUPERACAO } from "@/core/escola/aprovacao";
import { ANO_DO_PL, rotuloDeTarefas } from "@/core/escola/avaliacoes";
import type { AvaliacoesDoTrimestre, Trimestre } from "@/core/modelo";

/**
 * O regime de avaliação de um aluno: quantos períodos, quantas notas e
 * quais médias aprovam.
 *
 * Existe porque o colégio passou a ter **dois** regimes. O regular tem 3
 * trimestres de 3 avaliações; o EJA tem 2 bimestres de 1 avaliação só. Até
 * aqui o sistema assumia o regular em toda parte — `[1, 2, 3]` escrito à
 * mão em uma dúzia de arquivos —, e o EJA era avaliado como se fosse
 * regular: o boletim pedia Projeto e PL que não existem ali, e a média
 * nunca fechava porque o 3º bimestre nunca chegava.
 *
 * O regime vem do **curso**, e não da turma nem do aluno: é o curso que
 * define como se avalia. O ano entra junto porque a média que aprova e o
 * nome da 2ª avaliação mudaram em 2027.
 *
 * Passar o regime inteiro, em vez de `anoLetivo` e `cursoCodigo` soltos,
 * é o que impede meia dúzia de funções de reconstruírem a mesma regra cada
 * uma do seu jeito.
 */

export type CampoDeAvaliacao = keyof AvaliacoesDoTrimestre;

export interface RegimeDeAvaliacao {
  /** Os períodos do ano, em ordem: `[1, 2, 3]` ou `[1, 2]`. */
  periodos: Trimestre[];
  /** As avaliações de cada período, na ordem em que aparecem na tela. */
  avaliacoes: CampoDeAvaliacao[];
  /** Como o colégio chama o período: "Trimestre" ou "Bimestre". */
  nomeDoPeriodo: string;
  /** Como chama a média de fechamento: "anual" ou "semestral". */
  nomeDaMedia: string;
  /** Média que aprova sem recuperação. */
  mediaParaAprovar: number;
  /** Média que aprova depois da recuperação. */
  mediaAposRecuperacao: number;
  /** O rótulo de cada avaliação, já com o nome do ano. */
  rotulos: Record<CampoDeAvaliacao, string>;
}

/** O EJA avalia diferente: 2 bimestres, 1 avaliação cada. */
function ehEja(cursoCodigo: string | null | undefined): boolean {
  return typeof cursoCodigo === "string" && cursoCodigo.startsWith("eja");
}

export function regimeDoCurso(
  cursoCodigo: string | null | undefined,
  anoLetivo: number,
): RegimeDeAvaliacao {
  const rotulos: Record<CampoDeAvaliacao, string> = {
    projeto: "Projeto",
    tarefas: rotuloDeTarefas(anoLetivo),
    /*
      "AV" e não "Avaliação": é a abreviação que o boletim do colégio
      imprime, numa coluna estreita. O critério publicado a escreve por
      extenso, e as duas convivem — o documento explica, a tabela cabe.
    */
    av: "AV",
  };

  const comum = {
    mediaParaAprovar: mediaParaAprovacaoDireta(anoLetivo),
    mediaAposRecuperacao: MEDIA_APOS_RECUPERACAO,
    rotulos,
  };

  if (ehEja(cursoCodigo)) {
    return {
      ...comum,
      periodos: [1, 2],
      /*
        Uma avaliação só, e é o campo `av` — o mesmo do regular. Um campo
        novo exigiria migrar o schema das notas para guardar o que já cabe
        aqui, e faria "a nota do bimestre" ser uma coisa no EJA e outra no
        regular na hora de somar.
      */
      avaliacoes: ["av"],
      nomeDoPeriodo: "Bimestre",
      nomeDaMedia: "semestral",
    };
  }

  return {
    ...comum,
    periodos: [1, 2, 3],
    /*
      A ordem é a do critério do ano, e é a ordem em que as colunas
      aparecem na tela e no boletim. O critério de 2027 numera PL como a
      1ª nota; até 2026 o boletim do colégio abria por Projeto.

      Por ano pelo mesmo motivo do nome: a segunda via de um boletim de
      2026 tem de sair na ordem em que foi emitida. A média não muda com
      a ordem — as três somam e dividem por três —, mas o documento que a
      família guardou, sim.
    */
    avaliacoes:
      anoLetivo >= ANO_DO_PL
        ? ["tarefas", "projeto", "av"]
        : ["projeto", "tarefas", "av"],
    nomeDoPeriodo: "Trimestre",
    nomeDaMedia: "anual",
  };
}

/** O regime do colégio para quem não tem curso definido. */
export function regimePadrao(anoLetivo: number): RegimeDeAvaliacao {
  return regimeDoCurso(null, anoLetivo);
}
