import { describe, expect, it } from "vitest";

import { regimeDoCurso } from "@/core/escola/regime";

import type { Dependencia, Nota } from "@/core/modelo";
import {
  disciplinasEmRecuperacao,
  linhaDoBilingue,
  mediaDoBilingue,
  montarBoletim,
  montarLinhas,
  ordenarDisciplinas,
  somarFaltasPorTrimestre,
  trimestresLancados,
} from "@/features/notas/domain/boletim";

const REGULAR = regimeDoCurso("medio", 2026);
const EJA = regimeDoCurso("eja-medio", 2027);

const nota = (
  disciplinaId: string,
  trimestre: 1 | 2 | 3,
  notas: [number | null, number | null, number | null],
  faltas = 0,
): Nota =>
  ({
    anoLetivo: 2026,
    trimestre,
    matricula: "26007",
    turmaId: "2026-EM2A",
    disciplinaId,
    disciplinaNome: disciplinaId === "fisica" ? "Física" : "Artes",
    avaliacoes: { projeto: notas[0], tarefas: notas[1], av: notas[2] },
    faltas,
    origem: "portal",
  }) as Nota;

const anoCompleto = (disciplinaId: string, valor: number, faltas = 0) => [
  nota(disciplinaId, 1, [valor, valor, valor], faltas),
  nota(disciplinaId, 2, [valor, valor, valor], faltas),
  nota(disciplinaId, 3, [valor, valor, valor], faltas),
];

describe("montarLinhas", () => {
  it("agrupa as notas por disciplina", () => {
    const linhas = montarLinhas(
      [...anoCompleto("fisica", 7), ...anoCompleto("artes", 8)],
      {},
      1,
      REGULAR,
    );

    expect(linhas).toHaveLength(2);
    // Sem ordem cadastrada, o desempate é pelo nome.
    expect(linhas.map((l) => l.disciplinaNome)).toEqual(["Artes", "Física"]);
  });

  it("fecha a média anual e a situação", () => {
    const [fisica] = montarLinhas(anoCompleto("fisica", 7), {}, 1, REGULAR);

    expect(fisica.mediasPorTrimestre).toEqual({ "1": 7, "2": 7, "3": 7 });
    expect(fisica.mediaAnual).toBe(7);
    expect(fisica.situacao).toBe("aprovado");
  });

  it("aplica a recuperação lançada no boletim", () => {
    const [fisica] = montarLinhas(anoCompleto("fisica", 4), { fisica: 8 }, 1, REGULAR);

    expect(fisica.recuperacao).toBe(8);
    expect(fisica.mediaFinal).toBe(6);
    expect(fisica.situacao).toBe("aprovado");
  });

  it("soma as faltas dos três trimestres", () => {
    const [fisica] = montarLinhas(anoCompleto("fisica", 7, 2), {}, 1, REGULAR);

    expect(fisica.faltas).toBe(6);
  });

  it("com o ano em andamento a linha fica cursando", () => {
    const [fisica] = montarLinhas([nota("fisica", 1, [7, 7, 7])], {}, 1, REGULAR);

    expect(fisica.mediaAnual).toBeNull();
    expect(fisica.situacao).toBe("cursando");
  });

  it("frequência abaixo de 75% reprova em todas as disciplinas", () => {
    // O limite de 25% é da carga horária total, então quem passa dele
    // reprova em tudo.
    const linhas = montarLinhas(
      [...anoCompleto("fisica", 9), ...anoCompleto("artes", 9)],
      {},
      0.6,
      REGULAR,
    );

    expect(linhas.every((l) => l.situacao === "reprovado-por-falta")).toBe(true);
  });
});

describe("somarFaltasPorTrimestre", () => {
  it("soma por trimestre, entre disciplinas", () => {
    expect(
      somarFaltasPorTrimestre([
        nota("fisica", 1, [7, 7, 7], 2),
        nota("artes", 1, [7, 7, 7], 3),
        nota("fisica", 2, [7, 7, 7], 1),
      ]),
    ).toEqual({ "1": 5, "2": 1, "3": 0 });
  });

  it("sem notas devolve os três trimestres zerados", () => {
    expect(somarFaltasPorTrimestre([])).toEqual({ "1": 0, "2": 0, "3": 0 });
  });
});

describe("montarBoletim", () => {
  it("consolida disciplinas, faltas e situação do ano", () => {
    const boletim = montarBoletim({
      notas: [...anoCompleto("fisica", 7, 1), ...anoCompleto("artes", 4)],
      recuperacoes: {},
      dependencias: [],
      percentualDeFrequencia: 0.9,
      regime: REGULAR,
    });

    expect(boletim.disciplinas).toHaveLength(2);
    expect(boletim.faltasPorTrimestre).toEqual({ "1": 1, "2": 1, "3": 1 });
    // Artes em recuperação segura o resultado do ano.
    expect(boletim.situacao).toBe("recuperacao");
  });

  it("calcula as dependências com o cálculo próprio delas", () => {
    const dependencia = {
      disciplinaId: "matematica",
      disciplinaNome: "Matemática",
      tipo: "dependencia",
      p1: 6,
      p2: 8,
      total: null,
      recuperacao: null,
      media: null,
      situacao: "cursando",
    } as Dependencia;

    const boletim = montarBoletim({
      notas: [],
      recuperacoes: {},
      dependencias: [dependencia],
      percentualDeFrequencia: 1,
      regime: REGULAR,
    });

    expect(boletim.dependencias[0].total).toBe(14);
    expect(boletim.dependencias[0].media).toBe(7);
    expect(boletim.dependencias[0].situacao).toBe("aprovado");
  });

  it("a dependência não decide a situação do ano corrente", () => {
    const reprovada = {
      disciplinaId: "matematica",
      disciplinaNome: "Matemática",
      tipo: "dependencia",
      p1: 2,
      p2: 2,
      total: null,
      recuperacao: 2,
      media: null,
      situacao: "cursando",
    } as Dependencia;

    const boletim = montarBoletim({
      notas: anoCompleto("fisica", 8),
      recuperacoes: {},
      dependencias: [reprovada],
      percentualDeFrequencia: 1,
      regime: REGULAR,
    });

    expect(boletim.dependencias[0].situacao).toBe("reprovado");
    expect(boletim.situacao).toBe("aprovado");
  });

  it("sem notas o ano está em curso", () => {
    const boletim = montarBoletim({
      notas: [],
      recuperacoes: {},
      dependencias: [],
      percentualDeFrequencia: null,
      regime: REGULAR,
    });

    expect(boletim.situacao).toBe("cursando");
    expect(boletim.disciplinas).toEqual([]);
  });
});

describe("disciplinasEmRecuperacao", () => {
  it("lista o que a secretaria precisa convocar", () => {
    const linhas = montarLinhas(
      [...anoCompleto("fisica", 4), ...anoCompleto("artes", 8)],
      {},
      1,
      REGULAR,
    );

    expect(disciplinasEmRecuperacao(linhas).map((l) => l.disciplinaId)).toEqual(
      ["fisica"],
    );
  });
});

describe("trimestresLancados", () => {
  it("aponta os trimestres que já têm nota", () => {
    expect(
      trimestresLancados(
        [nota("fisica", 1, [7, 7, 7]), nota("fisica", 3, [7, 7, 7])],
        REGULAR,
      ),
    ).toEqual([1, 3]);
  });

  it("no EJA, o 3º período não é um período", () => {
    // Nota lançada no 3º por engano não vira coluna no boletim do EJA.
    expect(
      trimestresLancados(
        [nota("fisica", 1, [7, 7, 7]), nota("fisica", 3, [7, 7, 7])],
        EJA,
      ),
    ).toEqual([1]);
  });
});

describe("grade da turma", () => {
  it("mostra a disciplina sem nota nenhuma", () => {
    // Educação Física aparece no boletim impresso com as células em branco.
    // Montar só a partir das notas faria a disciplina sumir até alguém
    // lançar a primeira nota.
    const linhas = montarLinhas(anoCompleto("fisica", 7), {}, 1, REGULAR, [
      { disciplinaId: "fisica", disciplinaNome: "Física" },
      { disciplinaId: "educacao-fisica", disciplinaNome: "Educação Física" },
    ]);

    expect(linhas.map((l) => l.disciplinaNome)).toEqual([
      "Educação Física",
      "Física",
    ]);

    const semNota = linhas.find((l) => l.disciplinaId === "educacao-fisica")!;
    expect(semNota.mediaAnual).toBeNull();
    expect(semNota.mediaParcial).toBeNull();
    expect(semNota.situacao).toBe("cursando");
  });

  it("nota de disciplina fora da grade não é descartada", () => {
    // A alocação pode ter sido removida depois do lançamento; a nota do
    // aluno não pode sumir do boletim por causa disso.
    const linhas = montarLinhas(anoCompleto("fisica", 7), {}, 1, REGULAR, [
      { disciplinaId: "artes", disciplinaNome: "Artes" },
    ]);

    expect(linhas.map((l) => l.disciplinaId).sort()).toEqual([
      "artes",
      "fisica",
    ]);
  });

  it("sem grade, continua montando a partir das notas", () => {
    expect(montarLinhas(anoCompleto("fisica", 7), {}, 1, REGULAR)).toHaveLength(1);
  });
});

describe("mediaDoBilingue", () => {
  const projeto = {
    nivel: "N2",
    componentes: [
      { nome: "STEAM" as const, trimestres: { "1": 8.25 }, recuperacao: null },
      { nome: "ENGLISH" as const, trimestres: { "1": 9.5 }, recuperacao: null },
      { nome: "PROJECT" as const, trimestres: { "1": 9.5 }, recuperacao: null },
    ],
  };

  it("é a média dos três componentes", () => {
    // O boletim real: 8,25 + 9,50 + 9,50 dão os 9,08 da linha da grade.
    expect(mediaDoBilingue(projeto, "1")).toBe(9.08);
  });

  it("fica em branco no trimestre sem os três componentes", () => {
    expect(mediaDoBilingue(projeto, "2")).toBeNull();
  });

  it("sem Projeto Bilíngue não há média", () => {
    expect(mediaDoBilingue(null, "1")).toBeNull();
    expect(mediaDoBilingue({ nivel: null, componentes: [] }, "1")).toBeNull();
  });

  it("linhaDoBilingue devolve os três trimestres e a parcial", () => {
    const linha = linhaDoBilingue(projeto, REGULAR);

    expect(linha.mediasPorTrimestre).toEqual({ "1": 9.08, "2": null, "3": null });
    expect(linha.mediaParcial).toBe(9.08);
    // O ano não fechou: a média anual continua em branco.
    expect(linha.mediaAnual).toBeNull();
  });
});

describe("ordenarDisciplinas", () => {
  it("segue a ordem do boletim do colégio, não a alfabética", () => {
    const linhas = ordenarDisciplinas([
      { disciplinaNome: "Biologia", ordem: 90 },
      { disciplinaNome: "Português/Literatura", ordem: 10 },
      { disciplinaNome: "Geografia", ordem: 30 },
    ]);

    expect(linhas.map((l) => l.disciplinaNome)).toEqual([
      "Português/Literatura",
      "Geografia",
      "Biologia",
    ]);
  });

  it("disciplina sem ordem vai para o fim, e não some", () => {
    // Somindo, uma disciplina nova ficaria fora do boletim sem ninguém
    // perceber; no fim da lista, fica visível que falta ordená-la.
    const linhas = ordenarDisciplinas([
      { disciplinaNome: "Robótica", ordem: null },
      { disciplinaNome: "Física", ordem: 70 },
      { disciplinaNome: "Espanhol" },
    ]);

    expect(linhas.map((l) => l.disciplinaNome)).toEqual([
      "Física",
      "Espanhol",
      "Robótica",
    ]);
  });

  it("não altera a lista recebida", () => {
    const original = [
      { disciplinaNome: "Biologia", ordem: 90 },
      { disciplinaNome: "Física", ordem: 70 },
    ];

    ordenarDisciplinas(original);

    expect(original[0].disciplinaNome).toBe("Biologia");
  });
});

describe("montarLinhas com a ordem do cadastro", () => {
  it("monta a grade na ordem do boletim", () => {
    const linhas = montarLinhas(
      [...anoCompleto("biologia", 7), ...anoCompleto("portugues", 8)],
      {},
      1,
      REGULAR,
      [
        { disciplinaId: "biologia", disciplinaNome: "Biologia", ordem: 90 },
        {
          disciplinaId: "portugues",
          disciplinaNome: "Português/Literatura",
          ordem: 10,
        },
        {
          disciplinaId: "educacao-fisica",
          disciplinaNome: "Educação Física",
          ordem: 120,
        },
      ],
    );

    expect(linhas.map((l) => l.disciplinaNome)).toEqual([
      "Português/Literatura",
      "Biologia",
      "Educação Física",
    ]);
  });
});
