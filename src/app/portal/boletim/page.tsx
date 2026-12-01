import type { Metadata } from "next";

import { exigirArea } from "@/core/auth/guards";
import { mediaParaAprovacaoDireta } from "@/core/escola/aprovacao";
import { rotuloDeTarefas } from "@/core/escola/avaliacoes";
import { regimeDoCurso } from "@/core/escola/regime";
import { anoLetivoAtual } from "@/core/lib/ano-letivo";
import { Card } from "@/core/ui/card";
import { EmptyState } from "@/core/ui/states";
import { Boletim } from "@/features/notas/components/boletim";
import { BotaoDeImpressao } from "@/core/ui/botao-de-impressao";
import { CriterioPublicado } from "@/features/cursos/components/criterio-publicado";
import { resumoDoCriterio } from "@/features/cursos/domain/criterio";
import { criterioPublicado } from "@/features/cursos/services/criterios.server";
import {
  periodosDoRegime,
  trimestresLiberados,
  ultimoLiberado,
} from "@/features/notas/domain/liberacao";
import { quadroQueVale } from "@/features/notas/domain/boletim-manual";
import { boletimDoAluno } from "@/features/notas/services/notas.server";

export const metadata: Metadata = { title: "Boletim" };

export default async function BoletimDoPortalPage({
  searchParams,
}: PageProps<"/portal/boletim">) {
  const sessao = await exigirArea("consulta");
  const filtros = await searchParams;

  const ano = Number(filtros.ano) || anoLetivoAtual();

  const matriculas =
    sessao.role === "aluno"
      ? sessao.matricula
        ? [sessao.matricula]
        : []
      : sessao.alunosVinculados;

  if (matriculas.length === 0) {
    return (
      <Card>
        <EmptyState
          title="Nenhum aluno vinculado"
          description="Fale com a secretaria para vincular o seu acesso."
        />
      </Card>
    );
  }

  const boletins = (
    await Promise.all(
      matriculas.map((matricula) => boletimDoAluno(sessao, matricula, ano)),
    )
  ).filter((boletim) => boletim !== null);

  /**
   * Um critério por boletim, e não um só na página: filhos em cursos
   * diferentes podem ter critérios diferentes, e mostrar o de um ao lado do
   * boletim do outro seria pior que não mostrar nada.
   */
  const criterios = new Map(
    await Promise.all(
      boletins.map(
        async (boletim) =>
          [
            boletim.matricula,
            await criterioPublicado(ano, boletim.cursoCodigo),
          ] as const,
      ),
    ),
  );

  // O resumo do cabeçalho sai do critério publicado quando existe um. A
  // frase fixa que estava aqui só mudaria no dia em que alguém lembrasse
  // de editar o código.
  const primeiro = boletins[0] && criterios.get(boletins[0].matricula);

  return (
    <div className="flex flex-col gap-6">
      <div
        data-impressao="ocultar"
        className="flex flex-wrap items-start justify-between gap-4"
      >
        <div>
          <h1 className="text-ink text-xl font-semibold">Boletim</h1>
          <p className="text-ink-muted mt-1 text-sm">
            {primeiro
              ? resumoDoCriterio(primeiro)
              : `Média do trimestre = (Projeto + ${rotuloDeTarefas(ano)} + AV) ÷ 3. Aprovação com média ${mediaParaAprovacaoDireta(ano).toFixed(2).replace(".", ",")} e frequência de 75%.`}
          </p>
        </div>

        <BotaoDeImpressao />
      </div>

      {boletins.length === 0 ? (
        <Card>
          <EmptyState
            title="Boletim indisponível"
            description={`Nenhum boletim encontrado para ${ano}.`}
          />
        </Card>
      ) : (
        boletins.map((boletim) => {
          const regime = regimeDoCurso(boletim.cursoCodigo ?? null, ano);
          const liberados = trimestresLiberados(boletim, regime);
          const quadro = quadroQueVale(boletim);

          /*
            Com o boletim 2 oficial, é a marcação dele que libera — ele é
            do ano inteiro e escrito à mão, e não tem trimestre a liberar.
            A trava por trimestre continua valendo para o calculado.
          */
          const liberado =
            boletim.oficial === "manual" || liberados.length > 0;

          /**
           * Sem nenhum trimestre liberado, a família **não vê grade
           * nenhuma** — e precisa saber por quê.
           *
           * Mostrar o boletim vazio faria parecer que o colégio não lançou
           * nada, e a ligação para a secretaria seria a mesma que a
           * liberação quis evitar.
           */
          if (!liberado) {
            return (
              <Card key={boletim.matricula} title={boletim.nome}>
                <EmptyState
                  title="Boletim ainda não liberado"
                  description="As notas são publicadas quando o trimestre fecha. Assim que o colégio liberar, o boletim aparece aqui."
                />
              </Card>
            );
          }

          return (
          <Card key={boletim.matricula}>
            <Boletim
              nome={boletim.nome}
              matricula={boletim.matricula}
              turmaCodigo={boletim.turmaCodigo}
              segmentoRotulo={boletim.segmentoRotulo}
              cursoCodigo={boletim.cursoCodigo ?? null}
              serie={boletim.serie}
              dataMatricula={boletim.dataMatricula}
              anoLetivo={boletim.anoLetivo}
              disciplinas={quadro.disciplinas}
              faltasPorTrimestre={quadro.faltasPorTrimestre}
              percentualDeFrequencia={quadro.percentualDeFrequencia}
              situacao={quadro.situacao}
              projetoBilingue={boletim.documento?.projetoBilingue}
              eletivas={boletim.documento?.eletivas}
              dependencias={boletim.dependencias}
              observacoes={quadro.observacoes}
              rotulos={quadro.rotulos}
              ocultas={quadro.ocultas}
            />

            {/* Qual trimestre a família está vendo. Sem isto, quem abre
                em novembro com só o 1º liberado acha que o colégio parou
                de lançar nota. */}
            <p className="text-ink-muted mt-4 text-xs">
              {boletim.oficial === "manual"
                ? "Boletim emitido pela secretaria."
                : liberados.length === periodosDoRegime(regime).length
                  ? `Todos os ${regime.nomeDoPeriodo.toLowerCase()}s liberados.`
                  : `Liberado até o ${ultimoLiberado(boletim, regime)}º ${regime.nomeDoPeriodo.toLowerCase()}. Os demais aparecem quando o colégio publicar.`}
            </p>

            <CriterioPublicado
              criterio={criterios.get(boletim.matricula) ?? null}
            />
          </Card>
          );
        })
      )}
    </div>
  );
}
