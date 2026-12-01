/**
 * Como o colégio chama cada avaliação do trimestre, por ano letivo.
 *
 * O **campo** nunca muda: a nota continua gravada em `tarefas`, e os
 * lançamentos de todos os anos continuam válidos. O que muda é o rótulo
 * que a tela e o boletim imprimem.
 *
 * Por ano, e não uma troca de texto, pelo mesmo motivo da média que
 * aprova: reimprimir o boletim de 2026 tem de produzir o documento que a
 * família recebeu, com os nomes que estavam nele. Renomear para trás faria
 * a segunda via divergir da primeira — e é a segunda via que a família
 * leva para a escola seguinte.
 */

/** Primeiro ano letivo em que a 2ª avaliação se chama PL. */
export const ANO_DO_PL = 2027;

/**
 * O nome da 2ª avaliação do trimestre.
 *
 * Era "Tarefas" até 2026; o critério de 2027 passou a chamá-la "PL". É a
 * mesma avaliação, com o mesmo peso.
 */
export function rotuloDeTarefas(anoLetivo: number): string {
  return anoLetivo >= ANO_DO_PL ? "PL" : "Tarefas";
}
