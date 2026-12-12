import { useState } from "react";
import { Copy, Plus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/auth/AuthContext";
import { db, useB } from "@/data";
import { copiar, executar } from "@/lib/acoes";
import { faltaPO, poAberto, porNome, soma } from "@/lib/dominio";
import { num } from "@/lib/format";
import type { Fornecedor } from "@/lib/tipos";
import { Cabecalho, TabelaCard, Vazio } from "@/components/comum";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Campo, Checkbox, Input, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function Fornecedores() {
  const { base } = useB();
  const { pode } = useAuth();
  const [fm, setFm] = useState<Partial<Fornecedor> | null>(null);
  const lista = [...base.fornecedores].sort(porNome);
  const produtosDe = (id: string) => base.produtos.filter((p) => p.fornecedor_id === id || p.componentes.some((c) => c.fornecedor_id === id));
  return (
    <>
      <Cabecalho
        titulo="Fornecedores"
        descricao="Quem fornece cada produto ou componente (confecção, bordado). O e-mail é usado no pedido de compra e o prazo médio define a previsão de entrega."
        acoes={pode.direcao && <Button variant="marca" onClick={() => setFm({})}><Plus /> Novo fornecedor</Button>}
      />
      {fm && <FornecedorDialog f0={fm} onFechar={() => setFm(null)} />}
      {!lista.length ? (
        <Vazio titulo="Nenhum fornecedor cadastrado" descricao="Cadastre os fornecedores para montar pedidos de compra." acao={pode.direcao && <Button onClick={() => setFm({})}><Plus /> Novo fornecedor</Button>} />
      ) : (
        <TabelaCard>
          <table className="tabela">
            <thead><tr><th>Fornecedor</th><th>Contato e e-mail para pedidos</th><th>Telefone</th><th className="n">Prazo médio</th><th className="n">Produtos</th><th className="n">Pedidos abertos</th></tr></thead>
            <tbody>
              {lista.map((f) => {
                const abertos = base.pedidos.filter((p) => p.fornecedor_id === f.id && poAberto(p));
                return (
                  <tr key={f.id} className={(pode.direcao ? "clicavel " : "") + (f.ativo === false ? "apagada" : "")} tabIndex={pode.direcao ? 0 : -1}
                    onClick={() => pode.direcao && setFm(f)} onKeyDown={(e) => pode.direcao && e.key === "Enter" && setFm(f)}>
                    <td className="min-w-[200px] max-w-[260px]"><b>{f.nome}</b>{f.ativo === false && <Badge variant="cinza" className="ml-1.5">inativo</Badge>}{f.obs && <span className="sub">{f.obs}</span>}</td>
                    <td>
                      <span className="block text-xs text-muted-foreground">{f.contato || "sem contato"}</span>
                      {f.email ? (
                        <span className="flex items-center gap-1 whitespace-nowrap">{f.email}
                          <button className="text-muted-foreground hover:text-foreground" aria-label="Copiar e-mail" onClick={(e) => { e.stopPropagation(); copiar(f.email, "E-mail copiado"); }}><Copy className="h-3.5 w-3.5" /></button>
                        </span>
                      ) : <span className="text-erro">sem e-mail</span>}
                    </td>
                    <td className="whitespace-nowrap">{f.telefone || "—"}</td>
                    <td className="n">{f.prazo_medio_dias} dias</td>
                    <td className="n">{produtosDe(f.id).length}</td>
                    <td className="n whitespace-nowrap">{abertos.length ? `${abertos.length} · faltam ${num(soma(abertos, faltaPO))} pç` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TabelaCard>
      )}
      {!pode.direcao && <p className="mt-3 text-xs text-muted-foreground">Só a direção cadastra ou altera fornecedores.</p>}
    </>
  );
}

function FornecedorDialog({ f0, onFechar }: { f0: Partial<Fornecedor>; onFechar: () => void }) {
  const [f, setF] = useState({
    nome: f0.nome ?? "", contato: f0.contato ?? "", email: f0.email ?? "", telefone: f0.telefone ?? "",
    prazo: String(f0.prazo_medio_dias ?? 20), obs: f0.obs ?? "", ativo: f0.ativo !== false,
  });
  const [ocupado, setOcupado] = useState(false);
  const up = (x: Partial<typeof f>) => setF((o) => ({ ...o, ...x }));
  async function ok() {
    if (!f.nome.trim()) return toast.error("Informe o nome.");
    if (f.email && !/^\S+@\S+\.\S+$/.test(f.email.trim())) return toast.error("Confira o e-mail.");
    const linha: Partial<Fornecedor> = { nome: f.nome.trim(), contato: f.contato.trim(), email: f.email.trim(), telefone: f.telefone.trim(), prazo_medio_dias: Math.max(0, parseInt(f.prazo) || 20), obs: f.obs.trim(), ativo: f.ativo };
    setOcupado(true);
    const r = await executar(() => (f0.id ? db.update("fornecedores", { id: f0.id }, linha) : db.insert("fornecedores", [linha])), "Fornecedor salvo");
    setOcupado(false);
    if (r) onFechar();
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{f0.id ? "Editar fornecedor" : "Novo fornecedor"}</DialogTitle>
          <DialogDescription>Confecção, bordado ou qualquer outro serviço que entra no custo das peças.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 md:grid-cols-2">
          <Campo rotulo="Nome"><Input value={f.nome} onChange={(e) => up({ nome: e.target.value })} autoFocus /></Campo>
          <Campo rotulo="Contato (nome)"><Input value={f.contato} onChange={(e) => up({ contato: e.target.value })} /></Campo>
          <Campo rotulo="E-mail para pedidos"><Input type="email" value={f.email} onChange={(e) => up({ email: e.target.value })} /></Campo>
          <div className="grid grid-cols-[1fr_8rem] gap-3">
            <Campo rotulo="Telefone / WhatsApp"><Input type="tel" value={f.telefone} onChange={(e) => up({ telefone: e.target.value })} /></Campo>
            <Campo rotulo="Prazo médio (dias)"><Input type="number" min={0} value={f.prazo} onChange={(e) => up({ prazo: e.target.value })} /></Campo>
          </div>
        </div>
        <Campo rotulo="Observações (o que fornece, condições)"><Textarea rows={2} value={f.obs} onChange={(e) => up({ obs: e.target.value })} /></Campo>
        <DialogFooter className="items-center">
          <label className="mr-auto flex items-center gap-2 text-sm"><Checkbox checked={f.ativo} onChange={(c) => up({ ativo: c })} /> Ativo</label>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button disabled={ocupado} onClick={ok}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
