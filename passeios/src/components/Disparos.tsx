import { useState } from "react";
import { Ban, Check, ChevronDown, Copy, Download, Pencil, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { db, mudou } from "@/data";
import type { Aluno, Comunicado, Participacao, Passeio } from "@/lib/types";
import { PAPEIS, PUBLICOS, STATUS_COMUNICADO } from "@/lib/rotulos";
import { data, dataHora, hojeISO } from "@/lib/format";
import { destinatarios, infoDisparo, perdeuSentido, type StatusVisivel } from "@/lib/comunicados";
import { exportar, nomeArquivo } from "@/lib/exportar";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { useConfirmar } from "./comum";

export async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success("Texto copiado. Cole na agenda digital.");
  } catch {
    toast.error("Não foi possível copiar. Selecione o texto manualmente.");
  }
}

export async function marcarEnviado(c: Comunicado) {
  try {
    await db.marcarComunicadoEnviado(c.id);
    toast.success("Marcado como enviado.");
    mudou();
  } catch (e) {
    toast.error((e as Error).message);
  }
}

export async function dispensar(c: Comunicado) {
  try {
    await db.dispensarComunicado(c.id);
    toast.success("Disparo dispensado.");
    mudou();
  } catch (e) {
    toast.error((e as Error).message);
  }
}

/** Excluir um disparo da régua (o comunicado oficial não sai). Pede confirmação. */
export function useExcluirDisparo() {
  const { confirmar, dialogo } = useConfirmar();
  const excluir = async (c: Comunicado) => {
    if (c.chave === "oficial") return;
    if (!(await confirmar(`Excluir "${c.titulo}"?`, { descricao: "O disparo sai da régua e não volta ao recalcular as datas. Para deixar registrado que não foi enviado, use Dispensar.", perigo: true, acao: "Excluir disparo" }))) return;
    try {
      await db.remove("comunicados", { id: c.id });
      toast.success("Disparo excluído.");
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return { excluir, dialogo };
}

export function exportarDestinatarios(c: Comunicado, nomePasseio: string, lista: Participacao[], alunos: Map<string, Aluno>, turmaNome: Map<string, string>) {
  exportar(
    nomeArquivo("destinatarios", nomePasseio, c.chave),
    lista.map((p) => {
      const a = alunos.get(p.aluno_id);
      return { Turma: turmaNome.get(p.turma_id ?? "") ?? "", Matrícula: a?.matricula ?? "", Aluno: a?.nome ?? "", Responsável: a?.responsavel ?? "", "E-mail": a?.email ?? "" };
    }),
    "xlsx",
    "Destinatários",
  );
}

export function BadgeComunicado({ c, passeio }: { c: Comunicado; passeio?: Pick<Passeio, "data" | "status" | "vencimento_pagamento" | "prazo_confirmacao"> }) {
  const hoje = hojeISO();
  const aberto = c.status === "rascunho" || c.status === "aprovado";
  if (perdeuSentido(c, passeio, hoje)) return <Badge variant="cinza">Dispensável</Badge>;
  if (aberto && c.data_prevista && c.data_prevista < hoje) return <Badge variant="vermelho">Atrasado</Badge>;
  if (aberto && c.data_prevista === hoje) return <Badge variant="marca">Hoje</Badge>;
  if (aberto && c.data_prevista && c.data_prevista > hoje) return <Badge variant="cinza">Agendado</Badge>;
  const v = c.status === "enviado" ? "verde" : c.status === "aprovado" ? "azul" : "cinza";
  return <Badge variant={v}>{STATUS_COMUNICADO[c.status]}</Badge>;
}

/** Um disparo da régua: quando, para quem, quem envia e o texto pronto para a agenda digital. */
export function LinhaDisparo({
  c, participacoes, statusDe, alunos, turmaNome, nomePasseio, onEditar, nomeUsuario, podeExcluir, passeio,
}: {
  c: Comunicado;
  passeio?: Pick<Passeio, "data" | "status" | "vencimento_pagamento" | "prazo_confirmacao">;
  participacoes: Participacao[];
  statusDe: (id: string) => StatusVisivel;
  alunos: Map<string, Aluno>;
  turmaNome: Map<string, string>;
  nomePasseio: string;
  onEditar?: () => void;
  nomeUsuario?: (id: string | null) => string;
  podeExcluir?: boolean;
}) {
  const [aberto, setAberto] = useState<"texto" | "lista" | null>(null);
  const { excluir, dialogo } = useExcluirDisparo();
  const lista = destinatarios(c.publico, participacoes, statusDe);
  const info = infoDisparo(c);
  const pendente = c.status === "rascunho" || c.status === "aprovado";
  const bloqueado = c.chave === "oficial" && c.status !== "aprovado";
  // Só pede ação quando chega a data; os futuros ficam em modo de consulta.
  const vencido = !c.data_prevista || c.data_prevista <= hojeISO();
  const semSentido = perdeuSentido(c, passeio, hojeISO());
  // Quando há rodapé de ação, Copiar e Excluir ficam só nele.
  const rodape = pendente && vencido && !semSentido;
  return (
    <div className={cn("rounded-lg border bg-card", !pendente && "bg-muted/30")}>
      {dialogo}
      <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start">
        <div className="w-24 shrink-0 text-sm">
          <p className="font-semibold tabular-nums">{data(c.data_prevista)}</p>
          <BadgeComunicado c={c} passeio={passeio} />
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn("font-medium", !pendente && "text-muted-foreground")}>{c.titulo}</p>
          <p className="text-xs text-muted-foreground">{info.objetivo}</p>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span><span className="text-muted-foreground">Para: </span>{PUBLICOS[c.publico]} · <strong>{lista.length}</strong> família(s)</span>
            <span><span className="text-muted-foreground">Responsável: </span>{PAPEIS[info.responsavel].split(" ")[0]}</span>
            {!pendente && c.enviado_em && (
              <span className="text-muted-foreground">{c.status === "dispensado" ? "Dispensado" : "Enviado"} em {dataHora(c.enviado_em)}{nomeUsuario ? ` por ${nomeUsuario(c.enviado_por)}` : ""}</span>
            )}
          </div>
          {semSentido && (
            <p className="mt-1 text-xs text-muted-foreground">Este aviso perdeu o prazo e não precisa mais ser enviado. Depois do evento, só a cobrança continua.</p>
          )}
          {!semSentido && pendente && vencido && lista.length === 0 && c.publico !== "todos" && (
            <p className="mt-1 text-xs text-ok">Ninguém precisa receber este lembrete agora. Você pode dispensá-lo.</p>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 sm:justify-end">
          <Button size="sm" variant="ghost" onClick={() => setAberto(aberto === "texto" ? null : "texto")}>Texto <ChevronDown className={cn("transition-transform", aberto === "texto" && "rotate-180")} /></Button>
          <Button size="sm" variant="ghost" onClick={() => setAberto(aberto === "lista" ? null : "lista")}><Users /> Lista</Button>
          {pendente && !vencido && <Button size="sm" variant="ghost" onClick={() => copiar(c.texto)}><Copy /> Copiar</Button>}
          {onEditar && pendente && <Button size="icon" variant="ghost" onClick={onEditar} aria-label="Editar disparo"><Pencil /></Button>}
          {podeExcluir && !rodape && c.chave !== "oficial" && <Button size="icon" variant="ghost" className="text-erro" onClick={() => excluir(c)} aria-label="Excluir disparo" title="Excluir disparo"><Trash2 /></Button>}
        </div>
      </div>

      {aberto === "texto" && (
        <div className="border-t p-3">
          <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded bg-muted/40 p-3 font-sans text-sm">{c.texto}</pre>
        </div>
      )}
      {aberto === "lista" && (
        <div className="border-t p-3">
          <ul className="max-h-56 overflow-y-auto text-xs">
            {lista.map((p) => {
              const a = alunos.get(p.aluno_id);
              return <li key={p.id} className="border-b py-1 last:border-0">{turmaNome.get(p.turma_id ?? "")} · <strong>{a?.nome}</strong> — {a?.responsavel ?? "responsável não informado"}</li>;
            })}
            {!lista.length && <li className="text-muted-foreground">Nenhum destinatário no momento.</li>}
          </ul>
          {lista.length > 0 && <Button size="sm" variant="outline" className="mt-2" onClick={() => exportarDestinatarios(c, nomePasseio, lista, alunos, turmaNome)}><Download /> Exportar lista</Button>}
        </div>
      )}

      {semSentido && c.chave !== "oficial" && (
        <div className="flex flex-wrap gap-2 border-t bg-muted/20 px-3 py-2">
          <Button size="sm" variant="outline" onClick={() => dispensar(c)}><Ban /> Dispensar</Button>
        </div>
      )}
      {rodape && (
        <div className="flex flex-wrap gap-2 border-t bg-muted/20 px-3 py-2">
          <Button size="sm" variant="outline" onClick={() => copiar(c.texto)}><Copy /> Copiar texto</Button>
          <Button size="sm" variant="ok" onClick={() => marcarEnviado(c)} disabled={bloqueado} title={bloqueado ? "Aguardando aprovação da Direção" : undefined}>
            <Check /> Marcar como enviado
          </Button>
          {c.chave !== "oficial" && <Button size="sm" variant="ghost" onClick={() => dispensar(c)}><Ban /> Dispensar</Button>}
          {podeExcluir && c.chave !== "oficial" && <Button size="sm" variant="ghost" className="text-erro" onClick={() => excluir(c)}><Trash2 /> Excluir</Button>}
          {bloqueado && <span className="self-center text-xs text-muted-foreground">Aguardando aprovação da Direção.</span>}
        </div>
      )}
    </div>
  );
}
