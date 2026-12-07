import { describe, expect, it } from "vitest";

import { COLECOES } from "@/core/modelo";
import {
  citaDisciplina,
  listaEmTexto,
  motivoParaNaoApagar,
  rotuloDaDependencia,
  SOMEM_COM_A_DISCIPLINA,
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

describe("citaDisciplina", () => {
  it("acha no topo do documento, como numa nota", () => {
    expect(citaDisciplina({ disciplinaId: "fisica" }, "fisica")).toBe(true);
    expect(citaDisciplina({ disciplinaId: "artes" }, "fisica")).toBe(false);
  });

  it("acha dentro das linhas do boletim", () => {
    /*
      É o caso que uma consulta do Firestore não alcança. Sem isto, uma
      disciplina presente em sessenta boletins pareceria livre, e apagá-la
      deixaria cada um com uma linha apontando para o nada.
    */
    const boletim = {
      matricula: "26007",
      disciplinas: [
        { disciplinaId: "artes", mediaAnual: 8 },
        { disciplinaId: "fisica", mediaAnual: 7 },
      ],
    };

    expect(citaDisciplina(boletim, "fisica")).toBe(true);
    expect(citaDisciplina(boletim, "quimica")).toBe(false);
  });

  it("acha dentro das dependências", () => {
    const boletim = {
      dependencias: [{ disciplinaId: "matematica", p1: 6, p2: 7 }],
    };

    expect(citaDisciplina(boletim, "matematica")).toBe(true);
  });

  it("não confunde o id com outro campo de mesmo valor", () => {
    // `turmaId` igual a "fisica" não é uma disciplina citada.
    expect(citaDisciplina({ turmaId: "fisica" }, "fisica")).toBe(false);
  });

  it("não quebra com nulo, vazio ou tipos simples", () => {
    expect(citaDisciplina(null, "fisica")).toBe(false);
    expect(citaDisciplina(undefined, "fisica")).toBe(false);
    expect(citaDisciplina({}, "fisica")).toBe(false);
    expect(citaDisciplina([], "fisica")).toBe(false);
    expect(citaDisciplina("fisica", "fisica")).toBe(false);
  });
});

describe("motivoParaNaoApagar, para disciplinas", () => {
  it("fala de disciplina, e não de turma", () => {
    expect(
      motivoParaNaoApagar(
        [{ colecao: COLECOES.notas, quantos: 340 }],
        SOMEM_COM_A_DISCIPLINA,
        "A disciplina",
      ),
    ).toBe("A disciplina tem 340 notas.");
  });

  it("o vínculo de professor some junto, e não impede", () => {
    // Tirar a matéria do currículo encolhe a grade da turma: é o que se
    // quer. O vínculo sem a disciplina diria que um professor dá uma
    // matéria que não existe.
    expect(
      motivoParaNaoApagar(
        [{ colecao: COLECOES.alocacoes, quantos: 12 }],
        SOMEM_COM_A_DISCIPLINA,
        "A disciplina",
      ),
    ).toBeNull();
  });

  it("o boletim impede, porque é histórico", () => {
    expect(
      motivoParaNaoApagar(
        [
          { colecao: COLECOES.alocacoes, quantos: 12 },
          { colecao: COLECOES.boletins, quantos: 63 },
        ],
        SOMEM_COM_A_DISCIPLINA,
        "A disciplina",
      ),
    ).toBe("A disciplina tem 63 boletins.");
  });
});

describe("a auditoria nunca impede", () => {
  it("não conta como uso, nem para turma nem para disciplina", () => {
    /*
      Ela cita o documento porque registrou quem o criou. Contá-la
      impediria apagar qualquer coisa já salva uma vez — ou seja, tudo —
      e a frase diria "tem 11 em auditoria", que não diz nada a quem está
      na tela.
    */
    expect(
      motivoParaNaoApagar([{ colecao: COLECOES.auditoria, quantos: 11 }]),
    ).toBeNull();

    expect(
      motivoParaNaoApagar(
        [{ colecao: COLECOES.auditoria, quantos: 11 }],
        SOMEM_COM_A_DISCIPLINA,
        "A disciplina",
      ),
    ).toBeNull();
  });

  it("some da frase quando há outro motivo de verdade", () => {
    expect(
      motivoParaNaoApagar(
        [
          { colecao: COLECOES.auditoria, quantos: 11 },
          { colecao: COLECOES.notas, quantos: 105 },
        ],
        SOMEM_COM_A_DISCIPLINA,
        "A disciplina",
      ),
    ).toBe("A disciplina tem 105 notas.");
  });
});
