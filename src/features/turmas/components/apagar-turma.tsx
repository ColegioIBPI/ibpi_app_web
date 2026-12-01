"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/core/ui/button";
import { Modal } from "@/core/ui/modal";
import { apagarTurma } from "@/features/turmas/actions/apagar";

/**
 * Apagar uma turma criada por engano.
 *
 * O código da turma é parte do id (`2027-EM1A`): não há "renomear". Quem
 * digitou errado cria a certa e apaga esta, e sem o botão a errada ficava
 * para sempre na lista — atrapalhando justamente quem monta o ano
 * seguinte e precisa escolher o destino de uma turma.
 *
 * A recusa vem do servidor e não daqui: o botão não sabe quantas notas a
 * turma tem, e esconder o botão por conta própria só esconderia o motivo.
 * Melhor deixar clicar e responder o que encontrou.
 */
export function ApagarTurma({
  id,
  codigo,
  anoLetivo,
}: {
  id: string;
  codigo: string;
  anoLetivo: number;
}) {
  const router = useRouter();

  const [aberto, setAberto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function confirmar() {
    setErro(null);
    setOcupado(true);

    try {
      const resultado = await apagarTurma(id);

      if (!resultado.ok) {
        setErro(resultado.erro ?? "Não foi possível apagar.");
        return;
      }

      setAberto(false);
      router.replace("/gestao/turmas");
      router.refresh();
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setErro(null);
          setAberto(true);
        }}
      >
        <Trash2 className="size-4" aria-hidden />
        Apagar
      </Button>

      <Modal
        open={aberto}
        title={`Apagar a turma ${codigo}?`}
        onClose={() => setAberto(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              disabled={ocupado}
              onClick={() => setAberto(false)}
            >
              Voltar
            </Button>
            <Button variant="danger" loading={ocupado} onClick={confirmar}>
              Apagar {codigo}
            </Button>
          </div>
        }
      >
        {erro && (
          <p
            role="alert"
            className="border-danger bg-danger-surface text-danger mb-3 rounded-md border px-3 py-2 text-sm"
          >
            {erro}
          </p>
        )}

        <p className="text-ink text-sm">
          A turma <strong>{codigo}</strong> de {anoLetivo} some da lista,
          junto com os vínculos de professor dela. <strong>Não dá para
          desfazer.</strong>
        </p>

        <p className="text-ink-muted mt-3 text-sm">
          Serve para turma criada por engano. Se ela tiver aluno, nota ou
          chamada, o sistema recusa e diz o que encontrou — o histórico de
          quem passou por ela fica onde está.
        </p>
      </Modal>
    </>
  );
}
