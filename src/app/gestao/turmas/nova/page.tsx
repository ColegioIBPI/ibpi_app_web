import type { Metadata } from "next";

import { exigirPermissao } from "@/core/auth/guards";
import { anoLetivoEscolhido } from "@/core/escola/ano-letivo.server";
import { FormularioDeTurma } from "@/features/turmas/components/formulario-de-turma";
import { cursosAtivos } from "@/features/cursos/services/cursos.server";

export const metadata: Metadata = { title: "Nova turma" };

export default async function NovaTurmaPage() {
  await exigirPermissao("cadastros", "gerenciar");

  /*
    O padrão é o ano do **seletor**, e não o do calendário.

    Quem clica em "Nova turma" estando em 2027 quer uma turma de 2027 —
    mas o campo vinha com o ano do relógio, que em dezembro ainda é 2026.
    A turma nascia no ano errado sem nada na tela contradizer, e o erro só
    aparecia depois, como turma sobrando no ano anterior.

    O ano continua editável: montar 2028 em dezembro de 2026 é legítimo.
  */
  const anoLetivo = await anoLetivoEscolhido();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-ink text-xl font-semibold">Nova turma</h1>
        <p className="text-ink-muted mt-1 text-sm">
          O código e o ano formam o identificador da turma. Vem em{" "}
          <strong>{anoLetivo}</strong>, o ano do menu.
        </p>
      </div>

      <FormularioDeTurma
        anoLetivoPadrao={anoLetivo}
        cursos={await cursosAtivos()}
      />
    </div>
  );
}
