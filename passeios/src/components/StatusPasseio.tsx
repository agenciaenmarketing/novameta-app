import { Check } from "lucide-react";
import { STATUS_PASSEIO } from "@/lib/rotulos";
import { fluxo } from "@/lib/passeio";
import type { StatusPasseio } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";

export function BadgeStatus({ status }: { status: StatusPasseio }) {
  const v = status === "fechado" ? "cinza" : status === "cancelado" ? "vermelho" : status === "rascunho" || status === "precificacao" ? "amarelo" : status === "realizado" || status === "confirmado" ? "verde" : "azul";
  return <Badge variant={v as any}>{STATUS_PASSEIO[status]}</Badge>;
}

/** Barra de progresso do fluxo do passeio. */
export function BarraStatus({ status, gratuito }: { status: StatusPasseio; gratuito?: boolean }) {
  if (status === "cancelado") return <div className="rounded-md bg-red-50 px-3 py-2 text-sm font-medium text-red-800">Cancelado</div>;
  const FLUXO_PASSEIO = fluxo(gratuito);
  const atual = FLUXO_PASSEIO.indexOf(status);
  return (
    <ol className="flex w-full items-center gap-1 overflow-x-auto pb-1" aria-label="Status">
      {FLUXO_PASSEIO.map((s, i) => {
        const feito = i < atual;
        const corrente = i === atual;
        return (
          <li key={s} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <div className="flex w-full items-center">
              <div className={cn("h-1 flex-1 rounded", i === 0 ? "invisible" : feito || corrente ? "bg-marca-grafite" : "bg-muted")} />
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-[10px] font-bold",
                  feito && "border-marca-grafite bg-marca-grafite text-marca-amarelo",
                  corrente && "border-marca-grafite bg-marca-amarelo text-marca-grafite",
                  !feito && !corrente && "border-muted bg-card text-muted-foreground",
                )}
              >
                {feito ? <Check className="h-3 w-3" /> : i + 1}
              </span>
              <div className={cn("h-1 flex-1 rounded", i === FLUXO_PASSEIO.length - 1 ? "invisible" : feito ? "bg-marca-grafite" : "bg-muted")} />
            </div>
            <span className={cn("hidden text-center text-[11px] leading-tight sm:block", corrente ? "font-semibold" : "text-muted-foreground")}>{STATUS_PASSEIO[s]}</span>
          </li>
        );
      })}
    </ol>
  );
}
