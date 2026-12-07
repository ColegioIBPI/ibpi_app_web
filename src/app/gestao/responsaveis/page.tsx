import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { exigirPermissao } from "@/core/auth/guards";
import { anoLetivoEscolhido } from "@/core/escola/ano-letivo.server";
import { Card } from "@/core/ui/card";
import { EmptyState, LoadingState } from "@/core/ui/states";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/core/ui/table";
import { alunosDoAno } from "@/features/alunos/domain/matricula-do-ano";
import {
  listarAlunosVisiveis,
  listarMatriculasDoAno,
} from "@/features/alunos/services/alunos.server";
import { FiltrosDeResponsaveis } from "@/features/responsaveis/components/filtros";
import {
  filtrarResponsaveis,
  ordenarPorNome,
  responsaveisDoAno,
  temConta,
  type FiltroDeAcesso,
} from "@/features/responsaveis/domain/busca";
import { listarResponsaveis } from "@/features/responsaveis/services/responsaveis.server";

export const metadata: Metadata = { title: "Responsáveis" };

export default async function ResponsaveisPage({
  searchParams,
}: PageProps<"/gestao/responsaveis">) {
  const sessao = await exigirPermissao("cadastros", "gerenciar");
  const filtros = await searchParams;

  const anoLetivo = await anoLetivoEscolhido();

  /*
    A lista é **do ano selecionado**. Responsável não pertence a um ano:
    o vínculo dele é com o aluno, e é o aluno que tem matrícula de ano.
    Sem isto, 2027 sem aluno nenhum mostrava os responsáveis de 2026 sob
    o título de 2027, e a secretaria concluía que os alunos já tinham
    entrado.

    Quem é aluno do ano sai de `alunosDoAno`, a **mesma** função da lista
    de Alunos: duas respostas diferentes para a mesma pergunta é como as
    duas telas acabam discordando.
  */
  const [cadastrados, registros, todos] = await Promise.all([
    listarAlunosVisiveis(sessao),
    listarMatriculasDoAno(anoLetivo),
    listarResponsaveis(),
  ]);

  const { alunos } = alunosDoAno(cadastrados, registros, anoLetivo);

  const { responsaveis: doAno, foraDoAno } = responsaveisDoAno(
    todos,
    alunos.map((aluno) => aluno.matricula),
  );

  const encontrados = ordenarPorNome(
    filtrarResponsaveis(doAno, {
      termo: typeof filtros.q === "string" ? filtros.q : undefined,
      acesso: acesso(filtros.acesso),
    }),
  );

  const comAcesso = doAno.filter(temConta).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-ink text-xl font-semibold">Responsáveis</h1>
          <p className="text-ink-muted mt-1 text-sm">
            {encontrados.length === doAno.length
              ? `${doAno.length} cadastrados`
              : `${encontrados.length} de ${doAno.length}`}
            {` · ${comAcesso} com acesso ao Portal`}
            {` · ano letivo ${anoLetivo}`}
          </p>

          {foraDoAno > 0 && (
            <p className="text-ink-muted mt-1 text-sm">
              {foraDoAno}{" "}
              {foraDoAno === 1 ? "responsável não tem" : "responsáveis não têm"}{" "}
              filho matriculado em {anoLetivo} e não {foraDoAno === 1 ? "aparece" : "aparecem"}{" "}
              aqui. Troque o ano no menu para ver onde estão.
            </p>
          )}
        </div>

        <Link
          href="/gestao/responsaveis/novo"
          className="bg-brand-600 hover:bg-brand-700 inline-flex h-10 items-center gap-2 rounded-md px-4 text-sm font-medium text-white"
        >
          <Plus className="size-4" aria-hidden />
          Novo responsável
        </Link>
      </div>

      <Card>
        <Suspense fallback={<LoadingState title="Carregando filtros…" />}>
          <FiltrosDeResponsaveis />
        </Suspense>

        <div className="mt-6">
          {encontrados.length === 0 ? (
            <EmptyState
              title={
                doAno.length === 0
                  ? `Nenhum responsável em ${anoLetivo}`
                  : "Nenhum responsável encontrado"
              }
              description={
                doAno.length === 0
                  ? `Os responsáveis aparecem aqui conforme os filhos forem matriculados em ${anoLetivo}.`
                  : "Tente outro nome ou e-mail."
              }
            />
          ) : (
            <Table caption="Responsáveis cadastrados">
              <TableHead>
                <TableRow>
                  <TableHeaderCell>Responsável</TableHeaderCell>
                  <TableHeaderCell>E-mail</TableHeaderCell>
                  <TableHeaderCell>Alunos</TableHeaderCell>
                  <TableHeaderCell>Acesso</TableHeaderCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {encontrados.map((responsavel) => (
                  <TableRow key={responsavel.id}>
                    <TableCell>
                      <Link
                        href={`/gestao/responsaveis/${responsavel.id}`}
                        className="text-brand-600 font-medium hover:underline"
                      >
                        {responsavel.nome}
                      </Link>
                      {responsavel.parentesco && (
                        <span className="text-ink-muted ml-2 text-xs">
                          {responsavel.parentesco}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="break-all">
                      {responsavel.email ?? "—"}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {responsavel.alunosVinculados.length}
                    </TableCell>
                    <TableCell>
                      {temConta(responsavel) ? (
                        <span className="text-success">Ativo</span>
                      ) : (
                        <span className="text-ink-muted">Sem acesso</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </Card>
    </div>
  );
}

function acesso(valor: string | string[] | undefined): FiltroDeAcesso {
  return valor === "com-conta" || valor === "sem-conta" || valor === "sem-filho"
    ? valor
    : "todos";
}
