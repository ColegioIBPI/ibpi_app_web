import { describe, expect, it } from "vitest";

import { regimeDoCurso } from "@/core/escola/regime";

import {
  arredondar,
  calcularDependencia,
  calcularLinha,
  mediaAnual,
  mediaDoPeriodo,
  mediaFinal,
  mediaParcial,
  precisaDeRecuperacao,
  situacaoDaDisciplina,
  situacaoDoAno,
} from "@/features/notas/domain/calculo";

const REGULAR_2026 = regimeDoCurso("medio", 2026);
const REGULAR_2027 = regimeDoCurso("medio", 2027);
const EJA_2027 = regimeDoCurso("eja-medio", 2027);

const avaliacoes = (projeto: number | null, tarefas: number | null, av: number | null) => ({
  projeto,
  tarefas,
  av,
});

describe("mediaDoPeriodo", () => {
  it("é a média das três avaliações", () => {
    expect(mediaDoPeriodo(avaliacoes(6, 7, 8), REGULAR_2026)).toBe(7);
  });

  it("arredonda para duas casas, como o boletim do colégio", () => {
    // O boletim real: Projeto 7,83 + Tarefas 10,00 + AV 7,60 = 8,48.
    expect(mediaDoPeriodo(avaliacoes(7.83, 10, 7.6), REGULAR_2026)).toBe(8.48);
    expect(mediaDoPeriodo(avaliacoes(7.83, 4, 7), REGULAR_2026)).toBe(6.28);
  });

  it("fica em branco enquanto faltar avaliação", () => {
    // Dividir por 3 com a AV ausente mostraria 6,7 para um aluno com 10 e
    // 10 — número que assusta a família e não significa nada.
    expect(mediaDoPeriodo(avaliacoes(10, 10, null), REGULAR_2026)).toBeNull();
    expect(mediaDoPeriodo(avaliacoes(null, null, null), REGULAR_2026)).toBeNull();
  });

  it("aceita zero como nota lançada", () => {
    // Zero é nota; ausente é ausente. Confundir os dois apagaria a falta de
    // um aluno que de fato zerou a prova.
    expect(mediaDoPeriodo(avaliacoes(0, 6, 6), REGULAR_2026)).toBe(4);
  });

  it("não quebra sem avaliações", () => {
    expect(mediaDoPeriodo(undefined, REGULAR_2026)).toBeNull();
  });
});

describe("mediaDoPeriodo no EJA", () => {
  it("a média do bimestre é a própria Avaliação", () => {
    /*
      Uma avaliação só. Projeto e PL nem existem no EJA — ficam nulos no
      documento, e dividir por 3 daria 2,67 para um aluno que tirou 8.
    */
    expect(mediaDoPeriodo(avaliacoes(null, null, 8), EJA_2027)).toBe(8);
  });

  it("não espera as avaliações que o EJA não tem", () => {
    // Com o regime regular, esta mesma nota não fecharia média nenhuma.
    expect(mediaDoPeriodo(avaliacoes(null, null, 8), REGULAR_2027)).toBeNull();
  });

  it("fica em branco sem a Avaliação", () => {
    expect(mediaDoPeriodo(avaliacoes(10, 10, null), EJA_2027)).toBeNull();
  });
});

describe("mediaAnual no EJA", () => {
  it("fecha com dois bimestres, e não espera um terceiro", () => {
    /*
      Era o impasse do EJA: a média nunca fechava porque o 3º período
      nunca chegava, e o aluno ficava "cursando" para sempre.
    */
    expect(mediaAnual({ "1": 6, "2": 8 }, EJA_2027)).toBe(7);
    expect(mediaAnual({ "1": 6, "2": 8 }, REGULAR_2027)).toBeNull();
  });

  it("fica em branco com só um bimestre fechado", () => {
    expect(mediaAnual({ "1": 6 }, EJA_2027)).toBeNull();
  });

  it("ignora um 3º período que não deveria existir", () => {
    // Nota lançada por engano no 3º não entra na média do EJA.
    expect(mediaAnual({ "1": 6, "2": 8, "3": 0 }, EJA_2027)).toBe(7);
  });
});

describe("mediaAnual", () => {
  it("é a média dos três trimestres", () => {
    expect(mediaAnual({ "1": 6, "2": 7, "3": 8 }, REGULAR_2026)).toBe(7);
  });

  it("fica em branco enquanto um trimestre não fechou", () => {
    expect(mediaAnual({ "1": 6, "2": 7, "3": null }, REGULAR_2026)).toBeNull();
    expect(mediaAnual({ "1": 6, "2": 7 }, REGULAR_2026)).toBeNull();
  });

  it("arredonda para duas casas", () => {
    expect(mediaAnual({ "1": 5, "2": 6, "3": 8 }, REGULAR_2026)).toBe(6.33);
  });
});

describe("mediaParcial", () => {
  it("é a média dos trimestres já fechados", () => {
    // É o TOTAL que o boletim do colégio estampa ao longo do ano: com só o
    // 1º trimestre lançado, lá aparece a média dele.
    expect(mediaParcial({ "1": 8.48 }, REGULAR_2026)).toBe(8.48);
    expect(mediaParcial({ "1": 6, "2": 8 }, REGULAR_2026)).toBe(7);
  });

  it("fica em branco quando nenhum trimestre fechou", () => {
    expect(mediaParcial({}, REGULAR_2026)).toBeNull();
    expect(mediaParcial({ "1": null, "2": null, "3": null }, REGULAR_2026)).toBeNull();
  });

  it("não é a média anual: ela continua exigindo os três", () => {
    // Confundir as duas marcaria um aluno como reprovado em março.
    const parciais = { "1": 4 };

    expect(mediaParcial(parciais, REGULAR_2026)).toBe(4);
    expect(mediaAnual(parciais, REGULAR_2026)).toBeNull();
  });

  it("com os três fechados, as duas coincidem", () => {
    const fechado = { "1": 6, "2": 7, "3": 8 };

    expect(mediaParcial(fechado, REGULAR_2026)).toBe(
      mediaAnual(fechado, REGULAR_2026),
    );
  });
});

describe("precisaDeRecuperacao", () => {
  it("até 2026, abaixo de 5,0 vai para a recuperação final", () => {
    expect(precisaDeRecuperacao(4.9, REGULAR_2026)).toBe(true);
    expect(precisaDeRecuperacao(5, REGULAR_2026)).toBe(false);
  });

  it("de 2027 em diante, abaixo de 6,0 vai para a recuperação", () => {
    // O critério de 2027 subiu a aprovação direta: 5,5 deixou de passar
    // direto e passou a fazer a final.
    expect(precisaDeRecuperacao(5.5, REGULAR_2027)).toBe(true);
    expect(precisaDeRecuperacao(6, REGULAR_2027)).toBe(false);
  });

  it("sem média anual não há decisão a tomar", () => {
    expect(precisaDeRecuperacao(null, REGULAR_2026)).toBe(false);
    expect(precisaDeRecuperacao(null, REGULAR_2027)).toBe(false);
  });
});

describe("mediaFinal", () => {
  it("a recuperação entra numa nova média, não substitui a anual", () => {
    // Confirmado com a direção: (média anual + rec) ÷ 2.
    expect(mediaFinal(4, 8)).toBe(6);
  });

  it("sem recuperação a média final é a própria anual", () => {
    expect(mediaFinal(7.5, null)).toBe(7.5);
  });

  it("sem média anual não há média final", () => {
    expect(mediaFinal(null, 8)).toBeNull();
  });
});

describe("arredondar", () => {
  it("usa duas casas decimais", () => {
    expect(arredondar(4.996)).toBe(5);
    expect(arredondar(4.994)).toBe(4.99);
    expect(arredondar(8.477777)).toBe(8.48);
  });
});

describe("situacaoDaDisciplina", () => {
  // 2026 é o ano da regra antiga: aprovação direta com 5,0.
  const base = { recuperacao: null, percentualDeFrequencia: 1, regime: REGULAR_2026 };

  it("enquanto o ano não fecha, o aluno está cursando", () => {
    expect(
      situacaoDaDisciplina({ ...base, mediaAnual: null }),
    ).toBe("cursando");
  });

  it("média 5,0 com frequência aprova", () => {
    expect(situacaoDaDisciplina({ ...base, mediaAnual: 5 })).toBe("aprovado");
  });

  it("média abaixo de 5,0 manda para a recuperação, não reprova", () => {
    // A diferença importa: é o que a secretaria usa para convocar as finais.
    expect(situacaoDaDisciplina({ ...base, mediaAnual: 4.9 })).toBe(
      "recuperacao",
    );
  });

  it("a recuperação pode salvar o aluno", () => {
    expect(
      situacaoDaDisciplina({ ...base, mediaAnual: 4, recuperacao: 8 }),
    ).toBe("aprovado");
  });

  it("recuperação insuficiente reprova", () => {
    expect(
      situacaoDaDisciplina({ ...base, mediaAnual: 4, recuperacao: 5 }),
    ).toBe("reprovado");
  });

  it("frequência abaixo de 75% reprova mesmo com média boa", () => {
    expect(
      situacaoDaDisciplina({
        mediaAnual: 9,
        recuperacao: null,
        percentualDeFrequencia: 0.7,
        regime: REGULAR_2026,
      }),
    ).toBe("reprovado-por-falta");
  });

  it("75% exatos ainda aprova", () => {
    expect(
      situacaoDaDisciplina({
        mediaAnual: 7,
        recuperacao: null,
        percentualDeFrequencia: 0.75,
        regime: REGULAR_2026,
      }),
    ).toBe("aprovado");
  });

  it("sem frequência registrada a nota decide sozinha", () => {
    // No começo do ano não há o que calcular; reprovar por falta aqui
    // inventaria uma reprovação.
    expect(
      situacaoDaDisciplina({
        mediaAnual: 7,
        recuperacao: null,
        percentualDeFrequencia: null,
        regime: REGULAR_2026,
      }),
    ).toBe("aprovado");
  });

  it("média que arredonda para 5,00 aprova", () => {
    // O boletim estampa 5,00; dizer 'reprovado' seria indefensável.
    expect(
      situacaoDaDisciplina({ ...base, mediaAnual: arredondar(4.996) }),
    ).toBe("aprovado");
  });
});

describe("situacaoDaDisciplina, de 2027 em diante", () => {
  /*
    O critério de 2027 tem **dois** limites: 6,0 aprova direto, e quem
    fica abaixo faz a recuperação, que aprova com 5,0. Aplicar 6,0 nos
    dois pontos reprovaria quem o critério aprova.
  */
  const base = { recuperacao: null, percentualDeFrequencia: 1, regime: REGULAR_2027 };

  it("média 6,0 aprova direto", () => {
    expect(situacaoDaDisciplina({ ...base, mediaAnual: 6 })).toBe("aprovado");
  });

  it("média 5,5 passou a ir para a recuperação", () => {
    // Era o caso aprovado direto até 2026 — a mudança que mais aparece.
    expect(situacaoDaDisciplina({ ...base, mediaAnual: 5.5 })).toBe(
      "recuperacao",
    );
    expect(
      situacaoDaDisciplina({ ...base, mediaAnual: 5.5, regime: REGULAR_2026 }),
    ).toBe("aprovado");
  });

  it("a recuperação continua aprovando com 5,0, e não com 6,0", () => {
    // Média anual 4 e recuperação 6 dão final 5,0: aprovado.
    expect(
      situacaoDaDisciplina({ ...base, mediaAnual: 4, recuperacao: 6 }),
    ).toBe("aprovado");
  });

  it("média final abaixo de 5,0 reprova", () => {
    // Anual 4 e recuperação 5 dão 4,5.
    expect(
      situacaoDaDisciplina({ ...base, mediaAnual: 4, recuperacao: 5 }),
    ).toBe("reprovado");
  });

  it("frequência manda antes da média, como nos outros anos", () => {
    expect(
      situacaoDaDisciplina({
        mediaAnual: 9,
        recuperacao: null,
        percentualDeFrequencia: 0.7,
        regime: REGULAR_2027,
      }),
    ).toBe("reprovado-por-falta");
  });
});

describe("situacaoDoAno", () => {
  it("uma disciplina em curso segura o ano", () => {
    expect(situacaoDoAno(["aprovado", "cursando"])).toBe("cursando");
  });

  it("recuperação pendente segura o resultado", () => {
    expect(situacaoDoAno(["aprovado", "recuperacao"])).toBe("recuperacao");
  });

  it("uma reprovação reprova o ano", () => {
    expect(situacaoDoAno(["aprovado", "aprovado", "reprovado"])).toBe(
      "reprovado",
    );
  });

  it("reprovação por falta vale para o ano inteiro", () => {
    expect(situacaoDoAno(["aprovado", "reprovado-por-falta"])).toBe(
      "reprovado-por-falta",
    );
  });

  it("tudo aprovado aprova o ano", () => {
    expect(situacaoDoAno(["aprovado", "aprovado"])).toBe("aprovado");
  });

  it("sem disciplinas não há resultado", () => {
    expect(situacaoDoAno([])).toBe("cursando");
  });
});

describe("calcularDependencia", () => {
  it("total é P1 + P2 e a média é a metade", () => {
    expect(calcularDependencia({ p1: 6, p2: 8, recuperacao: null }, REGULAR_2026)).toEqual({
      total: 14,
      media: 7,
      situacao: "aprovado",
    });
  });

  it("fica em curso enquanto faltar prova", () => {
    expect(calcularDependencia({ p1: 6, p2: null, recuperacao: null }, REGULAR_2026)).toEqual({
      total: null,
      media: null,
      situacao: "cursando",
    });
  });

  it("média baixa vai para recuperação", () => {
    expect(
      calcularDependencia({ p1: 4, p2: 4, recuperacao: null }, REGULAR_2026).situacao,
    ).toBe("recuperacao");
  });

  it("vale pelo ano em que é cursada, não pelo de origem", () => {
    // Média 5,5 na dependência: aprovada em 2026, recuperação em 2027.
    const notas = { p1: 5, p2: 6, recuperacao: null };

    expect(calcularDependencia(notas, REGULAR_2026).situacao).toBe("aprovado");
    expect(calcularDependencia(notas, REGULAR_2027).situacao).toBe("recuperacao");
  });
});

describe("calcularLinha no EJA", () => {
  it("fecha a linha com dois bimestres de uma nota", () => {
    const bimestres = {
      "1": avaliacoes(null, null, 7),
      "2": avaliacoes(null, null, 9),
    };

    const linha = calcularLinha(bimestres, null, 1, EJA_2027);

    expect(linha.mediasPorTrimestre).toEqual({ "1": 7, "2": 9 });
    expect(linha.mediaAnual).toBe(8);
    // Acima de 6,0: aprovado sem recuperação, como no regular de 2027.
    expect(linha.situacao).toBe("aprovado");
  });

  it("não cria a coluna de um 3º período", () => {
    const linha = calcularLinha(
      { "1": avaliacoes(null, null, 7), "2": avaliacoes(null, null, 9) },
      null,
      1,
      EJA_2027,
    );

    expect(Object.keys(linha.mediasPorTrimestre)).toEqual(["1", "2"]);
  });

  it("manda para a recuperação abaixo de 6,0, e a final aprova com 5,0", () => {
    const fracos = {
      "1": avaliacoes(null, null, 5),
      "2": avaliacoes(null, null, 5),
    };

    expect(calcularLinha(fracos, null, 1, EJA_2027).situacao).toBe(
      "recuperacao",
    );
    // Média semestral 5,0 com recuperação 5,0 dá final 5,0: aprovado.
    expect(calcularLinha(fracos, 5, 1, EJA_2027).situacao).toBe("aprovado");
  });
});

describe("calcularLinha", () => {
  it("fecha a linha do boletim com os três trimestres", () => {
    const linha = calcularLinha(
      {
        "1": avaliacoes(6, 6, 6),
        "2": avaliacoes(7, 7, 7),
        "3": avaliacoes(8, 8, 8),
      },
      null,
      1,
      REGULAR_2026,
    );

    expect(linha.mediasPorTrimestre).toEqual({ "1": 6, "2": 7, "3": 8 });
    expect(linha.mediaAnual).toBe(7);
    expect(linha.mediaFinal).toBe(7);
    expect(linha.situacao).toBe("aprovado");
  });

  it("deixa a média anual em branco com o ano em andamento", () => {
    const linha = calcularLinha({ "1": avaliacoes(6, 6, 6) }, null, 1, REGULAR_2026);

    expect(linha.mediasPorTrimestre).toEqual({ "1": 6, "2": null, "3": null });
    expect(linha.mediaAnual).toBeNull();
    expect(linha.situacao).toBe("cursando");
  });

  it("aplica a recuperação no fechamento", () => {
    const linha = calcularLinha(
      {
        "1": avaliacoes(4, 4, 4),
        "2": avaliacoes(4, 4, 4),
        "3": avaliacoes(4, 4, 4),
      },
      8,
      1,
      REGULAR_2026,
    );

    expect(linha.mediaAnual).toBe(4);
    expect(linha.mediaFinal).toBe(6);
    expect(linha.situacao).toBe("aprovado");
  });

  it("em 2027 a linha fecha pela média 6,0", () => {
    const trimestres = {
      "1": avaliacoes(5, 5, 5),
      "2": avaliacoes(6, 6, 6),
      "3": avaliacoes(5, 5, 5),
    };

    // Média anual 5,33: aprovada em 2026, recuperação em 2027.
    expect(calcularLinha(trimestres, null, 1, REGULAR_2026).situacao).toBe("aprovado");
    expect(calcularLinha(trimestres, null, 1, REGULAR_2027).situacao).toBe(
      "recuperacao",
    );
  });
});
