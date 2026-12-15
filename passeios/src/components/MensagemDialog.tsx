import { Copy } from "lucide-react";
import { copiar } from "@/components/Disparos";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Mostra a mesma mensagem em dois formatos para copiar: curta (WhatsApp) e e-mail. Não envia nada. */
export function MensagemDialog({ titulo, descricao, curta, assunto, email, onFechar }: {
  titulo: string; descricao?: string; curta: string; assunto: string; email: string; onFechar: () => void;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{descricao ?? "Copie e envie pelo canal que preferir. Nada é enviado automaticamente."}</DialogDescription>
        </DialogHeader>
        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">WhatsApp / mensagem curta</p>
            <Button size="sm" variant="outline" onClick={() => copiar(curta)}><Copy /> Copiar</Button>
          </div>
          <pre className="whitespace-pre-wrap rounded bg-muted/40 p-3 font-sans text-sm">{curta}</pre>
        </section>
        <section className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold">E-mail</p>
            <div className="flex gap-1.5">
              <Button size="sm" variant="ghost" onClick={() => copiar(assunto)}><Copy /> Assunto</Button>
              <Button size="sm" variant="outline" onClick={() => copiar(email)}><Copy /> Texto</Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Assunto: <span className="text-foreground">{assunto}</span></p>
          <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded bg-muted/40 p-3 font-sans text-sm">{email}</pre>
        </section>
      </DialogContent>
    </Dialog>
  );
}
