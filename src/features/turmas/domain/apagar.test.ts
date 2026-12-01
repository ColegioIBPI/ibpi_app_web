import { describe, expect, it } from "vitest";

import { COLECOES } from "@/core/modelo";
import {
  listaEmTexto,
  motivoParaNaoApagar,
  rotuloDaDependencia,
} from "@/features/turmas/domain/apagar";

describe("motivoParaNaoApagar", () => {
  it("deixa apagar a turma que não tem nada dentro", () => {
    expect(
      motivoParaNaoApagar([
        { colecao: COLECOES.matriculas, quantos: 0 },
        { colecao: COLECOES.notas, quantos: 0 },
      ]),
    ).toBeNull();
  });

  it("deixa apagar a turma que só tem vínculo de professor", () => {
    /*
      Turma e vínculo nascem no mesmo ato da cópia de estrutura. Se o
      vínculo impedisse, nenhuma turma copiada por engano poderia ser
      desfeita — e a regra não serviria para o caso que a motivou.
    */
    expect(
      motivoParaNaoApagar([{ colecao: COLECOES.alocacoes, quantos: 11 }]),
    ).toBeNull();
  });

  it("recusa a turma com aluno dentro, dizendo quantos", () => {
    expect(
      motivoParaNaoApagar([{ colecao: COLECOES.matriculas, quantos: 1 }]),
    ).toBe("A turma tem 1 matrícula.");
  });

  it("junta as dependências numa frase só", () => {
    expect(
      motivoParaNaoApagar([
        { colecao: COLECOES.matriculas, quantos: 12 },
        { colecao: COLECOES.notas, quantos: 340 },
        { colecao: COLECOES.boletins, quantos: 1 },
      ]),
    ).toBe("A turma tem 12 matrículas, 340 notas e 1 boletim.");
  });

  it("ignora o vínculo quando há outra coisa, para não confundir o motivo", () => {
    // O vínculo some junto: citá-lo faria a pessoa tentar apagar vínculo
    // para liberar a turma, o que não mudaria nada.
    expect(
      motivoParaNaoApagar([
        { colecao: COLECOES.alocacoes, quantos: 11 },
        { colecao: COLECOES.notas, quantos: 3 },
      ]),
    ).toBe("A turma tem 3 notas.");
  });
});

describe("rotuloDaDependencia", () => {
  it("usa singular e plural", () => {
    expect(rotuloDaDependencia({ colecao: COLECOES.notas, quantos: 1 })).toBe(
      "1 nota",
    );
    expect(rotuloDaDependencia({ colecao: COLECOES.notas, quantos: 2 })).toBe(
      "2 notas",
    );
  });

  it("diz o nome técnico de uma coleção sem rótulo", () => {
    // Coleção criada depois da lista: feio é melhor que omitir.
    expect(
      rotuloDaDependencia({ colecao: COLECOES.contratos, quantos: 3 }),
    ).toBe("3 em contratos");
  });
});

describe("listaEmTexto", () => {
  it("usa a vírgula do português, com e antes do último", () => {
    expect(listaEmTexto(["a"])).toBe("a");
    expect(listaEmTexto(["a", "b"])).toBe("a e b");
    expect(listaEmTexto(["a", "b", "c"])).toBe("a, b e c");
  });

  it("devolve vazio sem itens", () => {
    expect(listaEmTexto([])).toBe("");
  });
});
