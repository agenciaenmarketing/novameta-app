import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { BarChart3, Calculator, ClipboardList, Download, FileCheck2, Info, Lock, Megaphone, Pencil, Smartphone, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { db, mudou } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import { usePasseio } from "@/hooks/usePasseio";
import { CANAIS_RESPOSTA, FLUXO_PASSEIO, MOTIVOS_NAO, RESPOSTAS, STATUS_COBRANCA, STATUS_PASSEIO } from "@/lib/rotulos";
import { podeTransicionar, proximoStatus, somenteLeitura } from "@/lib/passeio";
import { data } from "@/lib/format";
import { termos } from "@/lib/termos";
import { exportar, nomeArquivo } from "@/lib/exportar";
import type { StatusPasseio } from "@/lib/types";
import { Carregando, Erro, useConfirmar } from "@/components/comum";
import { BadgeStatus, BarraStatus } from "@/components/StatusPasseio";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AbaVisaoGeral } from "./passeio/AbaVisaoGeral";
import { AbaPedagogico } from "./passeio/AbaPedagogico";
import { AbaFinanceiro } from "./passeio/AbaFinanceiro";
import { AbaPrecificacao } from "./passeio/AbaPrecificacao";
import { AbaFechamento } from "./passeio/AbaFechamento";
import { AbaComunicados } from "./passeio/AbaComunicados";
import { AbaAvaliacao } from "./passeio/AbaAvaliacao";

export default function PasseioDetalhe() {
  const { id } = useParams();
  const { pode, usuario } = useAuth();
  const [params, setParams] = useSearchParams();
  const q = usePasseio(id);
  const { confirmar, dialogo } = useConfirmar();
  const nav = useNavigate();

  if (q.carregando && !q.dados) return <Carregando />;
  if (q.erro) return <Erro msg={q.erro} />;
  if (!q.dados || !q.derivados) return <Erro msg="Passeio/evento não encontrado." />;
  const d = q.dados;
  const p = d.passeio;
  const t = termos(p.tipo);
  const leitura = somenteLeitura(p);
  const papeis = usuario?.papeis ?? [];

  const abaPadrao = pode.direcao ? "geral" : pode.financeiro && !pode.coordenacao ? "financeiro" : "pedagogico";
  const aba = params.get("aba") ?? abaPadrao;

  const mudarStatus = async (para: StatusPasseio) => {
    const chk = podeTransicionar(p, para, papeis);
    if (!chk.ok) return toast.error(chk.motivo ?? "Sem permissão.");
    const irreversivel = para === "fechado" || para === "cancelado";
    const ok = await confirmar(`Mudar status para "${STATUS_PASSEIO[para]}"?`, {
      descricao: para === "fechado" ? `${t.O} ficará somente leitura. Só a Direção pode reabrir.` : para === "cancelado" ? `${t.O} será cancelado e ficará somente leitura.` : undefined,
      perigo: irreversivel,
      acao: "Confirmar",
    });
    if (!ok) return;
    try {
      await db.update("passeios", { id: p.id }, { status: para });
      toast.success(`Status: ${STATUS_PASSEIO[para]}`);
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const excluir = async () => {
    const ok = await confirmar(`Excluir ${t.o} “${p.nome}”?`, {
      descricao: `Apaga definitivamente ${t.o} com todas as respostas, cobranças, custos, comunicados, avaliações e histórico. Não dá para desfazer.`,
      perigo: true,
      acao: "Excluir definitivamente",
    });
    if (!ok) return;
    try {
      await db.remove("passeios", { id: p.id });
      toast.success(`${t.Nome} excluído.`);
      mudou();
      nav("/passeios");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const exportarLista = (formato: "xlsx" | "csv") => {
    const linhas = d.participacoes
      .map((x) => {
        const a = d.alunos.get(x.aluno_id);
        const base: Record<string, string> = {
          Turma: q.derivados!.turmaNome.get(x.turma_id ?? "") ?? "",
          Matrícula: a?.matricula ?? "",
          Aluno: a?.nome ?? "",
          Responsável: a?.responsavel ?? "",
          Telefone: a?.telefone ?? "",
          Resposta: RESPOSTAS[x.resposta],
          "Data da resposta": x.respondido_em ? data(x.respondido_em) : "",
          "Canal da resposta": x.canal_resposta ? CANAIS_RESPOSTA[x.canal_resposta] : "",
          "Respondido por": x.respondido_por ?? "",
          "Motivo do Não": x.motivo_nao ? MOTIVOS_NAO[x.motivo_nao] : "",
          Observações: x.observacoes ?? "",
        };
        const s = q.derivados!.statusDe(x.id);
        base["Pagamento"] = x.resposta !== "sim" ? "" : s === "nao_pago" ? "Não pago" : STATUS_COBRANCA[s];
        if (pode.financeiroCompleto && x.resposta === "sim") {
          const c = q.derivados!.cobPorPart.get(x.id);
          base["Valor"] = c?.valor != null ? String(c.valor).replace(".", ",") : "";
          base["Vencimento"] = data(c?.vencimento);
        }
        return base;
      })
      .sort((a, b) => a.Turma.localeCompare(b.Turma, "pt-BR") || a.Aluno.localeCompare(b.Aluno, "pt-BR"));
    exportar(nomeArquivo(t.nome, p.nome, p.data), linhas, formato, "Participantes");
  };

  const prox = proximoStatus(p.status);
  const opcoesStatus = FLUXO_PASSEIO.filter((s) => s !== p.status && podeTransicionar(p, s, papeis).ok);
  if (pode.direcao && p.status !== "cancelado" && p.status !== "fechado") opcoesStatus.push("cancelado");

  const trocarAba = (v: string) => {
    params.set("aba", v);
    setParams(params, { replace: true });
  };

  return (
    <div className="space-y-4">
      {dialogo}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold sm:text-2xl">{p.nome}</h1>
            <BadgeStatus status={p.status} />
            {leitura && <span className="flex items-center gap-1 text-xs text-muted-foreground"><Lock className="h-3 w-3" /> somente leitura</span>}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{t.emoji} {t.Nome} · {p.destino} · {data(p.data)}</p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          {pode.editarPedagogico && !leitura && <Button variant="outline" size="sm" asChild><Link to={`/passeios/${p.id}/editar`}><Pencil /> Editar dados</Link></Button>}
          {pode.editarPedagogico && <Button variant="outline" size="sm" asChild><Link to={`/passeios/${p.id}/presenca`}><Smartphone /> Modo presença</Link></Button>}
          <Button variant="outline" size="sm" onClick={() => exportarLista("xlsx")}><Download /> Exportar lista</Button>
          <Button variant="ghost" size="sm" onClick={() => exportarLista("csv")}>CSV</Button>
          {pode.direcao && <Button variant="ghost" size="sm" className="text-erro" onClick={excluir}><Trash2 /> Excluir</Button>}
        </div>
      </div>

      <div className="no-print flex flex-col gap-3 rounded-lg border bg-card p-3 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1"><BarraStatus status={p.status} /></div>
        <div className="flex flex-wrap gap-2 lg:w-auto">
          {prox && podeTransicionar(p, prox, papeis).ok && <Button size="sm" variant="marca" onClick={() => mudarStatus(prox)}>Avançar para {STATUS_PASSEIO[prox]}</Button>}
          {opcoesStatus.length > 0 && (
            <Select className="h-8 w-auto text-xs" value="" onChange={(e) => e.target.value && mudarStatus(e.target.value as StatusPasseio)} aria-label="Alterar status">
              <option value="">{p.status === "fechado" ? "Reabrir…" : "Outro status…"}</option>
              {opcoesStatus.map((s) => <option key={s} value={s}>{STATUS_PASSEIO[s]}</option>)}
            </Select>
          )}
        </div>
      </div>

      <Tabs value={aba} onValueChange={trocarAba}>
        <TabsList>
          <TabsTrigger value="geral"><Info /> Visão geral</TabsTrigger>
          {pode.verPedagogicoCompleto && <TabsTrigger value="pedagogico"><ClipboardList /> Pedagógico</TabsTrigger>}
          {pode.financeiroCompleto && <TabsTrigger value="financeiro"><Wallet /> Financeiro</TabsTrigger>}
          {pode.direcao && <TabsTrigger value="precificacao"><Calculator /> Precificação</TabsTrigger>}
          <TabsTrigger value="comunicados"><Megaphone /> Comunicados</TabsTrigger>
          <TabsTrigger value="avaliacao"><BarChart3 /> Avaliação</TabsTrigger>
          {pode.direcao && <TabsTrigger value="fechamento"><FileCheck2 /> Fechamento</TabsTrigger>}
        </TabsList>
        <TabsContent value="geral"><AbaVisaoGeral q={q} /></TabsContent>
        {pode.verPedagogicoCompleto && <TabsContent value="pedagogico"><AbaPedagogico q={q} /></TabsContent>}
        {pode.financeiroCompleto && <TabsContent value="financeiro"><AbaFinanceiro q={q} /></TabsContent>}
        {pode.direcao && <TabsContent value="precificacao"><AbaPrecificacao q={q} /></TabsContent>}
        <TabsContent value="comunicados"><AbaComunicados q={q} /></TabsContent>
        <TabsContent value="avaliacao"><AbaAvaliacao q={q} /></TabsContent>
        {pode.direcao && <TabsContent value="fechamento"><AbaFechamento q={q} /></TabsContent>}
      </Tabs>
    </div>
  );
}
