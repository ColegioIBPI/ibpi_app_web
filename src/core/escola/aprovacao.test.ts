import { describe, expect, it } from "vitest";

import {
  MEDIA_APOS_RECUPERACAO,
  mediaParaAprovacaoDireta,
} from "@/core/escola/aprovacao";

describe("mediaParaAprovacaoDireta", () => {
  it("5,0 até 2026 e 6,0 de 2027 em diante", () => {
    /*
      Por ano, e não por troca de constante: 2026 fechou com 5,0, e
      aplicar 6,0 retroativamente reprovaria hoje aluno que o colégio já
      declarou aprovado.
    */
    expect(mediaParaAprovacaoDireta(2025)).toBe(5);
    expect(mediaParaAprovacaoDireta(2026)).toBe(5);
    expect(mediaParaAprovacaoDireta(2027)).toBe(6);
    expect(mediaParaAprovacaoDireta(2028)).toBe(6);
  });
});

describe("MEDIA_APOS_RECUPERACAO", () => {
  it("continua 5,0, inclusive depois de 2027", () => {
    // O critério de 2027 mudou quem **faz** a recuperação, não quem passa
    // nela. Subir este número para 6,0 reprovaria quem o critério aprova.
    expect(MEDIA_APOS_RECUPERACAO).toBe(5);
    expect(MEDIA_APOS_RECUPERACAO).toBeLessThan(mediaParaAprovacaoDireta(2027));
  });
});
