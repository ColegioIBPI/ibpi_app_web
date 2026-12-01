import { describe, expect, it } from "vitest";

import { regimeDoCurso } from "@/core/escola/regime";

describe("regimeDoCurso", () => {
  it("o regular tem 3 trimestres de 3 avaliações", () => {
    const regime = regimeDoCurso("medio", 2027);

    expect(regime.periodos).toEqual([1, 2, 3]);
    expect(regime.nomeDoPeriodo).toBe("Trimestre");
    expect(regime.nomeDaMedia).toBe("anual");
  });

  it("de 2027 em diante o PL vem antes do Projeto", () => {
    /*
      O critério de 2027 numera PL como a 1ª nota. Até 2026 o boletim do
      colégio abria por Projeto, e a segunda via daquele ano tem de sair
      na ordem em que foi emitida.

      A média não muda com a ordem — as três somam e dividem por três.
    */
    expect(regimeDoCurso("medio", 2027).avaliacoes).toEqual([
      "tarefas",
      "projeto",
      "av",
    ]);
    expect(regimeDoCurso("medio", 2026).avaliacoes).toEqual([
      "projeto",
      "tarefas",
      "av",
    ]);
  });

  it("o EJA tem 2 bimestres de 1 avaliação", () => {
    /*
      Antes disto o EJA era avaliado como regular: o boletim pedia
      Projeto e PL que não existem ali, e a média nunca fechava porque o
      3º período nunca chegava.
    */
    const regime = regimeDoCurso("eja-medio", 2027);

    expect(regime.periodos).toEqual([1, 2]);
    expect(regime.avaliacoes).toEqual(["av"]);
    expect(regime.nomeDoPeriodo).toBe("Bimestre");
    expect(regime.nomeDaMedia).toBe("semestral");
  });

  it("vale para os dois cursos do EJA", () => {
    for (const curso of ["eja-medio", "eja-fundamental"]) {
      expect(regimeDoCurso(curso, 2027).periodos).toEqual([1, 2]);
    }
  });

  it("sem curso, vale o regime do colégio", () => {
    // Aluno sem curso no cadastro não pode deixar o boletim sem estrutura.
    expect(regimeDoCurso(null, 2027).periodos).toEqual([1, 2, 3]);
    expect(regimeDoCurso(undefined, 2027).periodos).toEqual([1, 2, 3]);
  });

  it("carrega as médias do ano, nos dois regimes", () => {
    for (const curso of ["medio", "eja-medio"]) {
      expect(regimeDoCurso(curso, 2026).mediaParaAprovar).toBe(5);
      expect(regimeDoCurso(curso, 2027).mediaParaAprovar).toBe(6);
      // A recuperação continua aprovando com 5,0 nos dois anos.
      expect(regimeDoCurso(curso, 2027).mediaAposRecuperacao).toBe(5);
    }
  });

  it("a 3ª avaliação continua sendo AV, a abreviação do boletim", () => {
    // O critério publicado a escreve "Avaliação"; a coluna é estreita.
    expect(regimeDoCurso("medio", 2027).rotulos.av).toBe("AV");
    expect(regimeDoCurso("eja-medio", 2027).rotulos.av).toBe("AV");
  });

  it("carrega o nome da 2ª avaliação do ano", () => {
    expect(regimeDoCurso("medio", 2026).rotulos.tarefas).toBe("Tarefas");
    expect(regimeDoCurso("medio", 2027).rotulos.tarefas).toBe("PL");
  });
});
