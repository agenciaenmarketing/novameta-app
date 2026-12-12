import { useState, type ReactNode } from "react";
import { Loader2, Inbox, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Etiqueta } from "@/lib/dominio";
import { tamRotulo } from "@/lib/format";
import { Card } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./ui/dialog";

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
  return <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{msg}</div>;
}

export function Aviso({ children, tom = "amarelo", className }: { children: ReactNode; tom?: "amarelo" | "vermelho" | "verde" | "neutro"; className?: string }) {
  const cor = {
    amarelo: "border-marca-laranja/40 bg-marca-laranja/10",
    vermelho: "border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200",
    verde: "border-green-300 bg-green-50 text-green-900 dark:border-green-900 dark:bg-green-950/40 dark:text-green-200",
    neutro: "bg-accent",
  }[tom];
  return <div className={cn("flex gap-2 rounded-md border p-3 text-sm", cor, className)}>{children}</div>;
}

export function Vazio({ titulo, descricao, acao, icone }: { titulo: string; descricao?: ReactNode; acao?: ReactNode; icone?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-6 py-12 text-center">
      <div className="text-muted-foreground">{icone ?? <Inbox className="h-8 w-8" />}</div>
      <p className="font-medium">{titulo}</p>
      {descricao && <p className="max-w-md text-sm text-muted-foreground">{descricao}</p>}
      {acao && <div className="mt-2">{acao}</div>}
    </div>
  );
}

export function Kpi({ rotulo, valor, detalhe, tom, destaque, className }: {
  rotulo: string; valor: ReactNode; detalhe?: ReactNode; tom?: "" | "up" | "down"; destaque?: "verde" | "amarelo" | "vermelho"; className?: string;
}) {
  const cor = destaque === "verde" ? "border-l-ok" : destaque === "amarelo" ? "border-l-alerta" : destaque === "vermelho" ? "border-l-erro" : "border-l-marca-amarelo";
  return (
    <Card className={cn("border-l-4 p-3 sm:p-4", cor, className)}>
      <p className="line-clamp-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{rotulo}</p>
      <p className="mt-1 whitespace-nowrap text-xl font-semibold tabular-nums 2xl:text-2xl">{valor}</p>
      {detalhe && <p className={cn("mt-0.5 text-xs text-muted-foreground", tom === "up" && "text-ok", tom === "down" && "text-erro")}>{detalhe}</p>}
    </Card>
  );
}

export function Kpis({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-[repeat(auto-fit,minmax(11.5rem,1fr))] gap-3", className)}>{children}</div>;
}

export function Cabecalho({ titulo, descricao, acoes }: { titulo: ReactNode; descricao?: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 grow basis-[26rem]">
        <h1 className="text-xl font-semibold sm:text-2xl">{titulo}</h1>
        {descricao && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{descricao}</p>}
      </div>
      {acoes && <div className="no-print flex flex-wrap items-center justify-end gap-2">{acoes}</div>}
    </div>
  );
}

export function Secao({ titulo, detalhe, acoes, children, className }: { titulo: ReactNode; detalhe?: ReactNode; acoes?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("mt-6", className)}>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-base font-semibold">{titulo}</h2>
        {detalhe && <span className="text-sm text-muted-foreground">{detalhe}</span>}
        {acoes && <div className="ml-auto">{acoes}</div>}
      </div>
      {children}
    </section>
  );
}

const TOM_BADGE = { verde: "verde", amarelo: "amarelo", vermelho: "vermelho", azul: "azul", cinza: "cinza" } as const;
export function Selo({ e }: { e: Etiqueta }) {
  return <Badge variant={TOM_BADGE[e[1]]}>{e[0]}</Badge>;
}

export function Tam({ t }: { t: string }) {
  return <span className="inline-flex min-w-[2rem] items-center justify-center rounded border bg-muted px-1.5 py-0.5 text-xs font-semibold">{tamRotulo(t)}</span>;
}

/** Botões de escolha única (segmentado). */
export function Segmentos<T extends string>({ valor, opcoes, onChange, pequeno, className }: {
  valor: T; opcoes: [T, ReactNode][]; onChange: (v: T) => void; pequeno?: boolean; className?: string;
}) {
  return (
    <div className={cn("seg", pequeno && "sm", className)} role="group">
      {opcoes.map(([k, r]) => (
        <button key={k} type="button" data-on={valor === k} onClick={() => onChange(k)}>{r}</button>
      ))}
    </div>
  );
}

/** Confirmação dentro da tela (sem confirm do navegador). */
export function useConfirmar() {
  const [estado, setEstado] = useState<{ titulo: string; descricao?: ReactNode; acao: string; perigo?: boolean; resolve: (v: boolean) => void } | null>(null);
  const confirmar = (titulo: string, opts: { descricao?: ReactNode; acao?: string; perigo?: boolean } = {}) =>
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
          <Button variant="outline" onClick={() => fechar(false)}>Voltar</Button>
          <Button variant={estado?.perigo ? "destructive" : "default"} onClick={() => fechar(true)}>{estado?.acao}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
  return { confirmar, dialogo };
}

export function Busca({ valor, onChange, placeholder = "Buscar…", className }: { valor: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cn("relative w-full sm:w-72", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-md border border-input bg-card pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </div>
  );
}

export function TabelaCard({ children, className }: { children: ReactNode; className?: string }) {
  return <Card className={cn("overflow-x-auto", className)}>{children}</Card>;
}

export function Progresso({ valor, total, className }: { valor: number; total: number; className?: string }) {
  const p = total ? (valor / total) * 100 : 0;
  return (
    <div className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div className={cn("h-full transition-all", valor > 0 && valor < total ? "bg-marca-laranja" : "bg-ok")} style={{ width: `${Math.max(0, Math.min(100, p))}%` }} />
    </div>
  );
}
