import { History } from "lucide-react";
import { db, useB, useDados } from "@/data";
import type { Evento } from "@/lib/tipos";
import { dataHora, moeda, tamRotulo } from "@/lib/format";

const ENTIDADE: Record<string, string> = {
  vendas: "Venda", venda_itens: "Item", venda_pagamentos: "Pagamento", pedidos_fornecedor: "Pedido", pedido_fornecedor_itens: "Item do pedido",
  entregas_fornecedor: "Entrega", entrega_fornecedor_itens: "Peças recebidas", ajustes_estoque: "Ajuste", ajuste_estoque_itens: "Item do ajuste",
  alunos: "Aluno", produtos: "Produto", produto_precos: "Preço", fornecedores: "Fornecedor", config: "Configurações", lancamentos_financeiros: "Lançamento",
  profiles: "Usuário", user_roles: "Perfil de acesso",
};
const CAMPO: Record<string, string> = {
  status: "situação", qtd: "quantidade", preco_unit: "preço", tamanho: "tamanho", tipo: "tipo", nome: "produto", produto_id: "produto",
  valor: "valor", forma: "forma", data: "data", parcelas: "parcelas", desconto: "desconto", canal: "pedido por", obs: "observação",
  cancelada: "cancelada", motivo_cancelamento: "motivo", aluno_nome: "aluno", aluno_serie: "série", aluno_turma: "turma", aluno_responsavel: "responsável",
  aluno_telefone: "telefone", aluno_id: "aluno", saldo_encerrado: "pendência encerrada", previsao_entrega: "previsão", data_envio: "data do pedido",
  fornecedor_id: "fornecedor", custo_unit: "custo", separado_em: "separado em", entregue_em: "entregue em", ativo: "ativo", role: "perfil",
};
const OCULTOS = new Set(["id", "venda_id", "pedido_id", "ajuste_id", "entrega_id", "custo", "separado_em", "entregue_em", "criado_por", "criado_em", "registrado_por", "vendedor_id", "numero"]);

function valor(campo: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (["valor", "preco_unit", "desconto", "custo_unit"].includes(campo)) return moeda(+v);
  if (campo === "tamanho") return tamRotulo(String(v));
  if (/^\d{4}-\d{2}-\d{2}T/.test(String(v))) return dataHora(String(v));
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return String(v).split("-").reverse().join("/");
  if (campo.endsWith("_id")) return "alterado";
  return String(v);
}

export function descreverEvento(e: Evento): string {
  const ent = ENTIDADE[e.entidade] ?? e.entidade;
  const m = (e.mudancas ?? {}) as Record<string, unknown>;
  if (e.acao === "insert") {
    if (e.entidade === "venda_itens") return `${ent} incluído: ${m.nome} ${tamRotulo(String(m.tamanho))} ×${m.qtd} (${m.status})`;
    if (e.entidade === "venda_pagamentos") return `${ent} registrado: ${valor("valor", m.valor)} · ${m.forma}`;
    if (e.entidade === "vendas") return `Venda registrada (pedido por ${m.canal})`;
    return `${ent} criado`;
  }
  if (e.acao === "delete") {
    if (e.entidade === "venda_itens") return `${ent} removido: ${m.nome} ${tamRotulo(String(m.tamanho))}`;
    if (e.entidade === "venda_pagamentos") return `${ent} removido: ${valor("valor", m.valor)} · ${m.forma}`;
    return `${ent} excluído`;
  }
  const partes = Object.entries(m).filter(([k]) => !OCULTOS.has(k)).map(([k, par]) => {
    const [a, b] = par as [unknown, unknown];
    return `${CAMPO[k] ?? k}: ${valor(k, a)} → ${valor(k, b)}`;
  });
  return partes.length ? `${ent} alterado · ${partes.join("; ")}` : `${ent} atualizado`;
}

/** Linha do tempo de alterações de um registro (venda, pedido…), com quem fez e quando. */
export function RegistroAlteracoes({ refId }: { refId: string }) {
  const { calc } = useB();
  const { dados } = useDados(() => db.select("eventos", { ref_id: refId }), [refId]);
  const lista = (dados ?? []).filter((e) => !(e.acao === "update" && descreverEvento(e).endsWith("atualizado"))).sort((a, b) => b.em.localeCompare(a.em));
  if (!lista.length) return null;
  return (
    <div className="space-y-1.5">
      <p className="flex items-center gap-1.5 text-sm font-semibold"><History className="h-4 w-4" /> Registro de alterações</p>
      <ol className="max-h-48 space-y-1 overflow-y-auto rounded-md border bg-muted/30 p-2 text-xs">
        {lista.map((e) => (
          <li key={e.id}>
            <span className="text-muted-foreground">{dataHora(e.em)} · <b className="text-foreground">{e.usuario_id ? calc.userMap.get(e.usuario_id) ?? "usuário" : "sistema"}</b> · </span>
            {descreverEvento(e)}
          </li>
        ))}
      </ol>
    </div>
  );
}
