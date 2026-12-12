import { MessageCircle, Tag } from "lucide-react";
import { useB } from "@/data";
import { linkWhats, msgChegada, type VendaC } from "@/lib/dominio";
import { tamRotulo } from "@/lib/format";
import { imprimir } from "@/print/imprimir";
import { EtiquetasImpressas } from "@/print/Recibo";
import { Aviso } from "../comum";
import { Button } from "../ui/button";

/** Encomendas recém-separadas (após chegada, ajuste ou "Separar"): aviso no WhatsApp e etiqueta. */
export function Liberadas({ ids, titulo }: { ids: string[]; titulo: string }) {
  const { base } = useB();
  if (!ids.length) return null;
  const set = new Set(ids);
  const vendas = base.vendas.filter((v) => v.itens.some((i) => set.has(i.id)));
  return (
    <Aviso tom="verde" className="flex-col">
      <b>{titulo} ({ids.length})</b>
      {vendas.map((v) => <LinhaLiberada key={v.id} v={v} ids={v.itens.filter((i) => set.has(i.id)).map((i) => i.id)} />)}
    </Aviso>
  );
}

function LinhaLiberada({ v, ids }: { v: VendaC; ids: string[] }) {
  const { base } = useB();
  const its = v.itens.filter((i) => ids.includes(i.id));
  const l = linkWhats(v.aluno_telefone, msgChegada(v, base.config.escola_nome, ids));
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="min-w-0 flex-1">{v.aluno_nome} · {its.map((i) => `${i.nome} ${tamRotulo(i.tamanho)}`).join(", ")}</span>
      <Button size="sm" variant="outline" onClick={() => imprimir(<EtiquetasImpressas v={v} itens={its} cfg={base.config} />, "etiqueta")}><Tag /> Etiqueta</Button>
      {l ? (
        <Button size="sm" variant="ok" asChild><a href={l} target="_blank" rel="noopener noreferrer"><MessageCircle /> Avisar responsável</a></Button>
      ) : <span className="text-xs text-muted-foreground">sem telefone</span>}
    </div>
  );
}
