import type { TipoDesconto } from "@/lib/tipos";
import { moeda } from "@/lib/format";
import { Input } from "../ui/input";

/** Desconto em R$ ou %: guarda o tipo e mostra o valor em reais que vai valer. */
export function CampoDesconto({ valor, tipo, onValor, onTipo, descontoReais }: {
  valor: string; tipo: TipoDesconto; onValor: (v: string) => void; onTipo: (t: TipoDesconto) => void; descontoReais: number;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span>Desconto</span>
      <div className="flex items-center gap-1.5">
        {tipo === "percentual" && descontoReais > 0 && <span className="text-xs text-muted-foreground">= {moeda(descontoReais)}</span>}
        <div className="seg sm" role="group" aria-label="Tipo de desconto">
          <button type="button" data-on={tipo === "valor"} onClick={() => onTipo("valor")}>R$</button>
          <button type="button" data-on={tipo === "percentual"} onClick={() => onTipo("percentual")}>%</button>
        </div>
        <Input className="h-8 w-20 text-right" inputMode="decimal" placeholder={tipo === "valor" ? "0,00" : "0"} aria-label={tipo === "valor" ? "Desconto em reais" : "Desconto em porcentagem"} value={valor} onChange={(e) => onValor(e.target.value)} />
      </div>
    </div>
  );
}
