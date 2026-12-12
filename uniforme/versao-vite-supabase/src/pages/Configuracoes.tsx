import { useState } from "react";
import { db, useB } from "@/data";
import { executar } from "@/lib/acoes";
import type { Config } from "@/lib/tipos";
import { Cabecalho, TabelaCard } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Campo, Checkbox, Input, Select, Textarea } from "@/components/ui/input";

export default function Configuracoes() {
  const { base } = useB();
  const [c, setC] = useState<Config>({ ...base.config });
  const [ocupado, setOcupado] = useState(false);
  const up = (x: Partial<Config>) => setC((o) => ({ ...o, ...x }));
  async function salvar() {
    setOcupado(true);
    const { criado_por: _a, criado_em: _b, atualizado_por: _c, atualizado_em: _d, ...resto } = c;
    await executar(() => db.update("config", { id: 1 }, {
      ...resto,
      estoque_minimo_padrao: Math.max(0, +c.estoque_minimo_padrao || 0), prazo_encomenda_dias: Math.max(1, +c.prazo_encomenda_dias || 15),
      alerta_retirada_dias: Math.max(1, +c.alerta_retirada_dias || 7), cobertura_dias: Math.max(1, +c.cobertura_dias || 30),
    }), "Configurações salvas");
    setOcupado(false);
  }
  return (
    <>
      <Cabecalho titulo="Configurações" descricao="Dados da escola (recibo e e-mails) e regras do sistema." />
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card className="space-y-3 p-4">
          <b>Dados da escola</b>
          <Campo rotulo="Nome"><Input value={c.escola_nome} onChange={(e) => up({ escola_nome: e.target.value })} /></Campo>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="CNPJ"><Input value={c.escola_cnpj} onChange={(e) => up({ escola_cnpj: e.target.value })} /></Campo>
            <Campo rotulo="Telefone"><Input value={c.escola_telefone} onChange={(e) => up({ escola_telefone: e.target.value })} /></Campo>
            <Campo rotulo="E-mail"><Input value={c.escola_email} onChange={(e) => up({ escola_email: e.target.value })} /></Campo>
            <Campo rotulo="Endereço"><Input value={c.escola_endereco} onChange={(e) => up({ escola_endereco: e.target.value })} /></Campo>
          </div>
          <Campo rotulo="Formato do recibo" ajuda="Formato padrão. Cada aparelho pode trocar ao lado do botão Imprimir recibo (ex.: tablet com maquininha em 58 mm).">
            <Select value={c.formato_recibo} onChange={(e) => up({ formato_recibo: e.target.value as Config["formato_recibo"] })}>
              <option value="a4">Folha A4 (duas vias com linha de corte)</option>
              <option value="80mm">Cupom 80 mm (bobina larga)</option>
              <option value="58mm">Cupom 58 mm (maquininha de cartão)</option>
            </Select>
          </Campo>
          {c.formato_recibo !== "a4" && (
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={c.cupom_duas_vias} onChange={(v) => up({ cupom_duas_vias: v })} /> Imprimir duas vias no cupom (responsável e secretaria)</label>
          )}
          <Campo rotulo="Texto no rodapé do recibo"><Textarea rows={2} placeholder="Ex.: política de trocas" value={c.rodape_recibo} onChange={(e) => up({ rodape_recibo: e.target.value })} /></Campo>
        </Card>
        <Card className="space-y-3 p-4">
          <b>Regras</b>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Estoque mínimo padrão" ajuda="por tamanho, quando o produto não define"><Input type="number" min={0} value={c.estoque_minimo_padrao} onChange={(e) => up({ estoque_minimo_padrao: +e.target.value })} /></Campo>
            <Campo rotulo="Prazo da encomenda (dias)" ajuda="depois disso, fica atrasada"><Input type="number" min={1} value={c.prazo_encomenda_dias} onChange={(e) => up({ prazo_encomenda_dias: +e.target.value })} /></Campo>
            <Campo rotulo="Alerta de retirada (dias)" ajuda="encomenda pronta e não retirada"><Input type="number" min={1} value={c.alerta_retirada_dias} onChange={(e) => up({ alerta_retirada_dias: +e.target.value })} /></Campo>
            <Campo rotulo="Cobertura de estoque (dias)" ajuda="usa o giro de vendas na sugestão de compra"><Input type="number" min={1} value={c.cobertura_dias} onChange={(e) => up({ cobertura_dias: +e.target.value })} /></Campo>
          </div>
          <Button variant="marca" disabled={ocupado} onClick={salvar}>Salvar configurações</Button>
        </Card>
        <Card className="space-y-3 p-4 lg:col-span-2">
          <b>Quem acessa o quê</b>
          <TabelaCard>
            <table className="tabela">
              <thead><tr><th>Perfil</th><th>Acesso</th></tr></thead>
              <tbody>
                <tr><td><b>Vendedor (secretaria)</b></td><td>Nova venda, encomendas (separar, entregar, cobrar), histórico (ver e editar), estoque (consulta e ajuste avulso), alunos e importação, fornecedores (consulta), prazos.</td></tr>
                <tr><td><b>Direção</b></td><td>Tudo do vendedor + compras e e-mail ao fornecedor, chegada de pedidos, contagem de estoque, painel, financeiro (lançamentos, mini DRE e fluxo de caixa), produtos e preços, fornecedores, configurações, usuários, exportações e desfazer ajustes.</td></tr>
              </tbody>
            </table>
          </TabelaCard>
          <p className="text-sm text-muted-foreground">As regras ficam no banco (RLS): o financeiro só é lido pela direção, e preços, produtos e fornecedores só são alterados por ela. Os perfis são definidos em Usuários.</p>
        </Card>
      </div>
    </>
  );
}
