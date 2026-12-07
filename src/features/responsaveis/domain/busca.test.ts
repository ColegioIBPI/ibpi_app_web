import { describe, expect, it } from "vitest";

import {
  filtrarResponsaveis,
  motivoParaNaoCriarConta,
  ordenarPorNome,
  podeCriarConta,
  responsaveisDoAno,
  temConta,
  type ResponsavelDaListagem,
} from "@/features/responsaveis/domain/busca";

const base: ResponsavelDaListagem = {
  nome: "Renata Gobato",
  email: "regobato@gmail.com",
  alunosVinculados: ["22022"],
  uid: null,
  ativo: true,
};

const lista: ResponsavelDaListagem[] = [
  base,
  {
    nome: "Sharisy Colavitti Antunes",
    email: "sharisy09@gmail.com",
    alunosVinculados: ["23016", "23017"],
    uid: "uid-sharisy",
    ativo: true,
  },
  {
    nome: "Tatiana Perecmanis",
    email: null,
    alunosVinculados: ["23001"],
    uid: null,
    ativo: true,
  },
  {
    nome: "Ivan Drummond Filho",
    email: "ivan@icloud.com",
    alunosVinculados: [],
    uid: null,
    ativo: true,
  },
];

describe("filtrarResponsaveis", () => {
  it("busca por parte do nome, sem acento", () => {
    expect(filtrarResponsaveis(lista, { termo: "colavitti" })).toHaveLength(1);
    expect(filtrarResponsaveis(lista, { termo: "SHARISY" })).toHaveLength(1);
  });

  it("busca também por e-mail — é como a secretaria identifica a família", () => {
    expect(filtrarResponsaveis(lista, { termo: "regobato" })).toHaveLength(1);
  });

  it("separa quem já tem acesso de quem não tem", () => {
    expect(filtrarResponsaveis(lista, { acesso: "com-conta" })).toHaveLength(1);
    expect(filtrarResponsaveis(lista, { acesso: "sem-conta" })).toHaveLength(3);
  });

  it("encontra os responsáveis sem filho vinculado", () => {
    // É o registro que não serve para nada até ser corrigido.
    const orfaos = filtrarResponsaveis(lista, { acesso: "sem-filho" });
    expect(orfaos).toHaveLength(1);
    expect(orfaos[0].nome).toBe("Ivan Drummond Filho");
  });

  it("combina busca e filtro", () => {
    expect(
      filtrarResponsaveis(lista, { termo: "a", acesso: "com-conta" }),
    ).toHaveLength(1);
  });

  it("sem filtro devolve todos", () => {
    expect(filtrarResponsaveis(lista)).toHaveLength(4);
    expect(filtrarResponsaveis([], { termo: "x" })).toEqual([]);
  });
});

describe("podeCriarConta", () => {
  it("permite quando há e-mail e filho vinculado", () => {
    expect(podeCriarConta(base)).toBe(true);
  });

  it("recusa quem já tem conta", () => {
    expect(podeCriarConta({ ...base, uid: "uid-existente" })).toBe(false);
    expect(temConta({ ...base, uid: "uid-existente" })).toBe(true);
  });

  it("recusa sem e-mail — é o login", () => {
    expect(podeCriarConta({ ...base, email: null })).toBe(false);
  });

  it("recusa sem filho vinculado", () => {
    // Sem vínculo, a pessoa entraria num portal vazio e as Security Rules
    // recusariam qualquer consulta que ela tentasse.
    expect(podeCriarConta({ ...base, alunosVinculados: [] })).toBe(false);
  });
});

describe("motivoParaNaoCriarConta", () => {
  it("não inventa motivo quando está tudo certo", () => {
    expect(motivoParaNaoCriarConta(base)).toBeNull();
  });

  it("explica cada impedimento em vez de só desabilitar o botão", () => {
    expect(motivoParaNaoCriarConta({ ...base, uid: "x" })).toMatch(/já tem/i);
    expect(motivoParaNaoCriarConta({ ...base, email: null })).toMatch(
      /e-mail/i,
    );
    expect(motivoParaNaoCriarConta({ ...base, alunosVinculados: [] })).toMatch(
      /vincule/i,
    );
  });

  it("aponta o impedimento mais forte primeiro", () => {
    // Já tendo conta, não interessa se falta e-mail.
    expect(motivoParaNaoCriarConta({ ...base, uid: "x", email: null })).toMatch(
      /já tem/i,
    );
  });
});

describe("ordenarPorNome", () => {
  it("ordena em português ignorando acento", () => {
    expect(ordenarPorNome(lista).map((r) => r.nome)).toEqual([
      "Ivan Drummond Filho",
      "Renata Gobato",
      "Sharisy Colavitti Antunes",
      "Tatiana Perecmanis",
    ]);
  });
});

describe("responsaveisDoAno", () => {
  const resp = (nome: string, alunos: string[]) => ({
    nome,
    alunosVinculados: alunos,
    ativo: true,
  });

  it("mostra quem tem filho matriculado no ano", () => {
    const { responsaveis } = responsaveisDoAno(
      [resp("Marta", ["26007"]), resp("Paulo", ["25009"])],
      ["26007"],
    );

    expect(responsaveis.map((r) => r.nome)).toEqual(["Marta"]);
  });

  it("tira quem só tem filho de outro ano, e diz quantos são", () => {
    /*
      O caso real: 2027 sem aluno nenhum mostrava os responsáveis de 2026
      sob o título de 2027, e a secretaria concluía que os alunos já
      tinham entrado.
    */
    const { responsaveis, foraDoAno } = responsaveisDoAno(
      [resp("Marta", ["26007"]), resp("Paulo", ["25009"])],
      [],
    );

    expect(responsaveis).toEqual([]);
    expect(foraDoAno).toBe(2);
  });

  it("basta um filho no ano para o responsável aparecer", () => {
    // Irmãos em anos diferentes: um já passou, o outro não.
    const { responsaveis, foraDoAno } = responsaveisDoAno(
      [resp("Marta", ["26007", "27001"])],
      ["27001"],
    );

    expect(responsaveis).toHaveLength(1);
    expect(foraDoAno).toBe(0);
  });

  it("quem não tem filho vinculado aparece em qualquer ano", () => {
    /*
      Ele não é de ano nenhum. Escondê-lo o tornaria inalcançável e
      deixaria o filtro "sem filho" sempre vazio — que é justamente o
      filtro para encontrá-lo.
    */
    const { responsaveis, foraDoAno } = responsaveisDoAno(
      [resp("Sem filho", [])],
      [],
    );

    expect(responsaveis.map((r) => r.nome)).toEqual(["Sem filho"]);
    expect(foraDoAno).toBe(0);
  });

  it("não conta duas vezes quem tem vários filhos fora do ano", () => {
    const { foraDoAno } = responsaveisDoAno(
      [resp("Marta", ["26007", "26008", "26009"])],
      [],
    );

    expect(foraDoAno).toBe(1);
  });
});
