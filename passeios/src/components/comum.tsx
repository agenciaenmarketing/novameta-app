import { useState, type ReactNode } from "react";
import { Loader2, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";
import type { Semaforo } from "@/lib/metricas";

export function Logo({ className }: { className?: string }) {
  return <img src={`${import.meta.env.BASE_URL}logo.png`} alt="Colégio Nova Meta" className={cn("h-10 w-auto object-contain", className)} />;
}

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" /> {texto}
    </div>
  );
}

export function Erro({ msg }: { msg: string }) {
  return <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">{msg}</div>;
}

export function Vazio({ titulo, descricao, acao, icone }: { titulo: string; descricao?: string; acao?: ReactNode; icone?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-12 text-center">
      <div className="text-muted-foreground">{icone ?? <Inbox className="h-8 w-8" />}</div>
      <p className="font-medium">{titulo}</p>
      {descricao && <p className="max-w-md text-sm text-muted-foreground">{descricao}</p>}
      {acao && <div className="mt-2">{acao}</div>}
    </div>
  );
}

export function Kpi({ rotulo, valor, detalhe, destaque, className }: { rotulo: string; valor: ReactNode; detalhe?: ReactNode; destaque?: "verde" | "amarelo" | "vermelho"; className?: string }) {
  const cor = destaque === "verde" ? "border-l-ok" : destaque === "amarelo" ? "border-l-alerta" : destaque === "vermelho" ? "border-l-erro" : "border-l-marca-amarelo";
  return (
    <Card className={cn("border-l-4 p-3 sm:p-4", cor, className)}>
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{rotulo}</p>
      <p className="mt-1 font-display text-xl font-bold tabular-nums sm:text-2xl">{typeof valor === "string" ? valor.replace(/^-/, "\u2011") : valor}</p>
      {detalhe && <p className="mt-0.5 text-xs text-muted-foreground">{detalhe}</p>}
    </Card>
  );
}

export function Cabecalho({ titulo, descricao, acoes }: { titulo: ReactNode; descricao?: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">{titulo}</h1>
        {descricao && <p className="mt-1 text-sm text-muted-foreground">{descricao}</p>}
      </div>
      {acoes && <div className="no-print flex flex-wrap gap-2">{acoes}</div>}
    </div>
  );
}

export function PontoSemaforo({ s }: { s: Semaforo }) {
  const cor = s === "verde" ? "bg-ok" : s === "amarelo" ? "bg-alerta" : "bg-erro";
  const rot = s === "verde" ? "Na meta" : s === "amarelo" ? "Atenção" : "Crítico";
  return <span className={cn("inline-block h-3 w-3 rounded-full", cor)} title={rot} aria-label={rot} />;
}

/** Confirmação para ações irreversíveis. */
export function useConfirmar() {
  const [estado, setEstado] = useState<{ titulo: string; descricao?: string; acao: string; perigo?: boolean; resolve: (v: boolean) => void } | null>(null);
  const confirmar = (titulo: string, opts: { descricao?: string; acao?: string; perigo?: boolean } = {}) =>
    new Promise<boolean>((resolve) => setEstado({ titulo, descricao: opts.descricao, acao: opts.acao ?? "Confirmar", perigo: opts.perigo, resolve }));
  const fechar = (v: boolean) => {
    estado?.resolve(v);
    setEstado(null);
  };
  const dialogo = (
    <Dialog open={!!estado} onOpenChange={(o) => !o && fechar(false)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{estado?.titulo}</DialogTitle>
          {estado?.descricao && <DialogDescription>{estado.descricao}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => fechar(false)}>Cancelar</Button>
          <Button variant={estado?.perigo ? "destructive" : "default"} onClick={() => fechar(true)}>{estado?.acao}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
  return { confirmar, dialogo };
}

export function Busca({ valor, onChange, placeholder = "Buscar…", className }: { valor: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <input
      value={valor}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={cn("h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-64", className)}
    />
  );
}

/** Renderiza markdown simples (tópicos e negrito) vindo da IA ou das regras. */
export function TextoMarkdown({ texto }: { texto: string }) {
  const linhas = texto.split("\n");
  return (
    <div className="space-y-1 text-sm">
      {linhas.map((l, i) => {
        const t = l.trim();
        if (!t) return <div key={i} className="h-1" />;
        const html = t
          .replace(/&/g, "&amp;").replace(/</g, "&lt;")
          .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
          .replace(/^#+\s*(.*)$/, "<strong>$1</strong>");
        if (/^[-*•]\s/.test(t)) return <p key={i} className="pl-4 -indent-3" dangerouslySetInnerHTML={{ __html: "• " + html.replace(/^[-*•]\s/, "") }} />;
        return <p key={i} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </div>
  );
}
