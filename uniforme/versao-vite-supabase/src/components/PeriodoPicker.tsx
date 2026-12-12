import { ChevronLeft, ChevronRight } from "lucide-react";
import { deslocarRef, refPadrao, type Gran } from "@/lib/dominio";
import { hoje } from "@/lib/format";
import { Button } from "./ui/button";
import { Input, Select } from "./ui/input";
import { Segmentos } from "./comum";

export interface PeriodoSel { gran: Gran; ref: string }

export function PeriodoPicker({ p, set }: { p: PeriodoSel; set: (p: PeriodoSel) => void }) {
  const y0 = +hoje().slice(0, 4);
  const anos = Array.from({ length: 6 }, (_, i) => String(y0 - i));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmentos valor={p.gran} opcoes={[["dia", "Dia"], ["mes", "Mês"], ["ano", "Ano"]]} onChange={(g) => set({ gran: g, ref: refPadrao(g) })} />
      <Button variant="outline" size="icon" aria-label="Período anterior" onClick={() => set({ ...p, ref: deslocarRef(p, -1) })}><ChevronLeft /></Button>
      {p.gran === "dia" && <Input type="date" className="w-40" value={p.ref} onChange={(e) => e.target.value && set({ ...p, ref: e.target.value })} />}
      {p.gran === "mes" && <Input type="month" className="w-40" value={p.ref} onChange={(e) => e.target.value && set({ ...p, ref: e.target.value })} />}
      {p.gran === "ano" && <Select className="w-28" value={p.ref} onChange={(e) => set({ ...p, ref: e.target.value })}>{anos.map((a) => <option key={a}>{a}</option>)}</Select>}
      <Button variant="outline" size="icon" aria-label="Próximo período" onClick={() => set({ ...p, ref: deslocarRef(p, 1) })}><ChevronRight /></Button>
    </div>
  );
}
