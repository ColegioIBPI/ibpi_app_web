import { chaveDeComparacao } from "@/features/migracao/domain/texto";

/**
 * Busca e classificação da listagem de responsáveis.
 *
 * Mesma abordagem da listagem de alunos: são 118 registros, então a
 * filtragem acontece em memória no servidor, o que permite buscar por
 * qualquer parte do nome, sem acento, e também por e-mail.
 */

export interface ResponsavelDaListagem {
  nome: string;
  email?: string | null;
  alunosVinculados: string[];
  uid?: string | null;
  ativo: boolean;
}

export type FiltroDeAcesso = "todos" | "com-conta" | "sem-conta" | "sem-filho";

export interface FiltroDeResponsaveis {
  termo?: string;
  acesso?: FiltroDeAcesso;
}

export function filtrarResponsaveis<T extends ResponsavelDaListagem>(
  responsaveis: readonly T[],
  filtro: FiltroDeResponsaveis = {},
): T[] {
  const termo = chaveDeComparacao(filtro.termo ?? "");
  const acesso = filtro.acesso ?? "todos";

  return responsaveis.filter((responsavel) => {
    if (acesso === "com-conta" && !temConta(responsavel)) return false;
    if (acesso === "sem-conta" && temConta(responsavel)) return false;
    if (acesso === "sem-filho" && responsavel.alunosVinculados.length > 0) {
      return false;
    }

    if (!termo) return true;

    return (
      chaveDeComparacao(responsavel.nome).includes(termo) ||
      chaveDeComparacao(responsavel.email ?? "").includes(termo)
    );
  });
}

export interface ResponsaveisDoAno<T> {
  responsaveis: T[];
  /** Quantos têm filho no cadastro, mas nenhum matriculado neste ano. */
  foraDoAno: number;
}

/**
 * Os responsáveis de quem estuda no ano selecionado.
 *
 * Responsável não pertence a um ano: o vínculo dele é com o aluno, e é o
 * **aluno** que tem matrícula de ano. Listar todos num ano sem aluno
 * nenhum — como 2027 antes da virada — mostra os responsáveis de 2026 sob
 * o título de 2027, e a secretaria conclui que os alunos já entraram.
 *
 * Quem não tem filho vinculado **continua aparecendo**, em qualquer ano.
 * Ele não é de ano nenhum, e escondê-lo o tornaria inalcançável — além de
 * deixar o filtro "sem filho" permanentemente vazio, que é justamente o
 * filtro para encontrá-lo.
 *
 * Quem tem filho, mas nenhum matriculado no ano, sai da lista e entra na
 * contagem: a tela diz quantos são, em vez de deixá-los sumir.
 */
export function responsaveisDoAno<T extends ResponsavelDaListagem>(
  responsaveis: readonly T[],
  /** As matrículas que a lista de Alunos mostra naquele ano. */
  matriculasDoAno: readonly string[],
): ResponsaveisDoAno<T> {
  const doAno = new Set(matriculasDoAno);

  const resultado: T[] = [];
  let foraDoAno = 0;

  for (const responsavel of responsaveis) {
    if (responsavel.alunosVinculados.length === 0) {
      resultado.push(responsavel);
      continue;
    }

    if (responsavel.alunosVinculados.some((aluno) => doAno.has(aluno))) {
      resultado.push(responsavel);
      continue;
    }

    foraDoAno += 1;
  }

  return { responsaveis: resultado, foraDoAno };
}

export function temConta(responsavel: ResponsavelDaListagem): boolean {
  return Boolean(responsavel.uid);
}

/**
 * O responsável pode receber conta de acesso?
 *
 * Exige e-mail (é o login) e ao menos um filho vinculado — sem vínculo, a
 * pessoa entraria num portal vazio, e as Security Rules recusariam qualquer
 * consulta que ela tentasse.
 */
export function podeCriarConta(responsavel: ResponsavelDaListagem): boolean {
  return (
    !temConta(responsavel) &&
    Boolean(responsavel.email) &&
    responsavel.alunosVinculados.length > 0
  );
}

/** Explica o que falta, para a tela não só desabilitar o botão em silêncio. */
export function motivoParaNaoCriarConta(
  responsavel: ResponsavelDaListagem,
): string | null {
  if (temConta(responsavel)) return "Este responsável já tem acesso.";
  if (!responsavel.email) {
    return "Cadastre um e-mail: é com ele que o responsável entra no Portal.";
  }
  if (responsavel.alunosVinculados.length === 0) {
    return "Vincule ao menos um aluno antes de criar o acesso — sem vínculo, o Portal aparece vazio.";
  }
  return null;
}

export function ordenarPorNome<T extends ResponsavelDaListagem>(
  responsaveis: readonly T[],
): T[] {
  return [...responsaveis].sort((a, b) =>
    a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }),
  );
}
