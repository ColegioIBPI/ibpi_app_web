/**
 * As médias que aprovam, por ano letivo.
 *
 * Mora ao lado de `frequencia.ts` e pelo mesmo motivo: são os dois
 * números que decidem se um aluno passa de ano, e decisão dessas não pode
 * estar espalhada por telas nem presa dentro do cálculo do boletim — o
 * cadastro de critérios precisa dos mesmos valores para a tela nascer
 * preenchida com o que o sistema de fato aplica.
 *
 * Não importa nada: são números do regimento, e deixá-los sem dependência
 * é o que permite que tanto `core/modelo` quanto `features/notas` leiam
 * daqui sem ciclo.
 */

/**
 * Primeiro ano letivo em que a aprovação direta exige 6,0.
 *
 * Até 2026 o colégio aprovava com 5,0, e os boletins daquele ano foram
 * fechados assim. Aplicar 6,0 retroativamente reprovaria, hoje, aluno que
 * o colégio já declarou aprovado — por isso a regra é por ano, e não uma
 * troca de constante.
 */
export const ANO_DA_MEDIA_SEIS = 2027;

/**
 * Média que aprova **sem** recuperação, no ano letivo dado.
 *
 * Abaixo dela o aluno vai para a recuperação final; não é reprovação.
 */
export function mediaParaAprovacaoDireta(anoLetivo: number): number {
  return anoLetivo >= ANO_DA_MEDIA_SEIS ? 6 : 5;
}

/**
 * Média que aprova **depois** da recuperação.
 *
 * Continua 5,0, inclusive de 2027 em diante: o que o critério novo mudou
 * foi só quem precisa fazer a recuperação, não quem passa nela.
 */
export const MEDIA_APOS_RECUPERACAO = 5;
