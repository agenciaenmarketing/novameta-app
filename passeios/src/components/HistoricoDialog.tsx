import { History } from "lucide-react";
import { db, useDados } from "@/data";
import type { Historico } from "@/lib/types";
import { CANAIS_RESPOSTA, RESPOSTAS, STATUS_COBRANCA } from "@/lib/rotulos";
import { Carregando, Erro } from "@/components/comum";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const ORIGENS: Record<string, string> = { layers: "Importação Layers", sophia: "Relatório SophiA", manual: "Alteração manual" };

function rotulo(h: Historico, v: string | null) {
  if (!v) return "—";
  if (h.tipo === "resposta") return RESPOSTAS[v as keyof typeof RESPOSTAS] ?? v;
  return STATUS_COBRANCA[v as keyof typeof STATUS_COBRANCA] ?? v;
}

/** Linha do tempo de uma participação: quem alterou, quando, por onde a família informou e a origem. */
export function HistoricoDialog({ participacaoId, nome, tipo, usuarios, onFechar }: {
  participacaoId: string;
  nome: string;
  tipo: "resposta" | "pagamento";
  usuarios: Map<string, string>;
  onFechar: () => void;
}) {
  const { dados, carregando, erro } = useDados(async () => {
    const hs = await db.select("historico", { participacao_id: participacaoId });
    return hs.filter((h) => h.tipo === tipo).sort((a, b) => b.em.localeCompare(a.em));
  }, [participacaoId, tipo]);

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><History className="h-5 w-5" /> Histórico de {tipo === "resposta" ? "respostas" : "pagamento"}</DialogTitle>
          <DialogDescription>{nome}</DialogDescription>
        </DialogHeader>
        {carregando ? <Carregando /> : erro ? <Erro msg={erro} /> : !dados?.length ? (
          <p className="text-sm text-muted-foreground">Nenhuma alteração registrada.</p>
        ) : (
          <ol className="max-h-[60vh] space-y-2 overflow-y-auto">
            {dados.map((h) => (
              <li key={h.id} className="rounded-md border p-2 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <span className="font-medium">{rotulo(h, h.de)} → {rotulo(h, h.para)}</span>
                  <span className="text-xs text-muted-foreground">{new Date(h.em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</span>
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Por: <strong className="text-foreground">{h.usuario_id ? usuarios.get(h.usuario_id) ?? "usuário" : "sistema"}</strong>
                  {h.origem && <> · {ORIGENS[h.origem] ?? h.origem}</>}
                  {h.canal && <> · família informou por: <strong className="text-foreground">{CANAIS_RESPOSTA[h.canal as keyof typeof CANAIS_RESPOSTA] ?? h.canal}</strong></>}
                  {h.detalhe && <> · {h.detalhe}</>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}
