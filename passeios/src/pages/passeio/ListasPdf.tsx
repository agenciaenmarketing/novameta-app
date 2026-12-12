import { useState } from "react";
import { Download, FileDown, Printer } from "lucide-react";
import { toast } from "sonner";
import type { PasseioQ } from "@/hooks/usePasseio";
import type { Participacao } from "@/lib/types";
import { CANAIS_RESPOSTA, MOTIVOS_NAO, RESPOSTAS, STATUS_COBRANCA } from "@/lib/rotulos";
import { data } from "@/lib/format";
import { termos } from "@/lib/termos";
import { exportar, nomeArquivo } from "@/lib/exportar";
import { pdfFichaRespostas, pdfListaSala, type LinhaLista } from "@/lib/pdf";
import { useAuth } from "@/auth/AuthContext";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type FiltroLista = "confirmados_pagos" | "todos_sim";

/** Botão "Listas e PDFs": ficha de respostas por turma, lista de presença e planilha. */
export function ListasPdf({ q, variante = "marca", pequeno = true }: { q: PasseioQ; variante?: "marca" | "outline"; pequeno?: boolean }) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <Button size={pequeno ? "sm" : "default"} variant={variante} onClick={() => setAberto(true)}><Printer /> Listas e PDFs</Button>
      {aberto && <ListasDialog q={q} onFechar={() => setAberto(false)} />}
    </>
  );
}

function ListasDialog({ q, onFechar }: { q: PasseioQ; onFechar: () => void }) {
  const d = q.dados!;
  const x = q.derivados!;
  const p = d.passeio;
  const t = termos(p.tipo);
  const { pode } = useAuth();
  const [turmaFicha, setTurmaFicha] = useState("");
  const [turmaLista, setTurmaLista] = useState("");
  const [filtro, setFiltro] = useState<FiltroLista>("confirmados_pagos");
  const comPlano = d.planos.length > 0;
  const nome = (pt: Participacao) => d.alunos.get(pt.aluno_id)?.nome ?? "";
  const turmas = [...new Set(d.participacoes.map((pt) => pt.turma_id ?? ""))]
    .map((id) => d.todasTurmas.find((tt) => tt.id === id) ?? { id, nome: "Sem série", professor: null })
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }));
  const pagamento = (pt: Participacao) => {
    if (pt.resposta !== "sim") return "";
    const s = x.statusDe(pt.id);
    if (s === "pago" || s === "isento" || s === "reembolsado" || s === "cancelado") return STATUS_COBRANCA[s];
    return s === "vencido" ? "Não pago (vencido)" : "Não pago";
  };

  const ficha = () => {
    const sel = turmas.filter((tt) => !turmaFicha || tt.id === turmaFicha);
    const fichas = sel.map((tt) => ({
      turma: tt.nome,
      professor: tt.professor ?? null,
      linhas: d.participacoes.filter((pt) => (pt.turma_id ?? "") === tt.id).sort((a, b) => nome(a).localeCompare(nome(b), "pt-BR")).map((pt) => ({
        aluno: nome(pt),
        resposta: RESPOSTAS[pt.resposta],
        plano: x.planoDe(pt),
        data: pt.respondido_em ? data(pt.respondido_em) : "",
        canal: pt.canal_resposta ? CANAIS_RESPOSTA[pt.canal_resposta] : "",
        pagamento: pagamento(pt),
      })),
    })).filter((f) => f.linhas.length);
    if (!fichas.length) return toast.info("Nenhum aluno.");
    pdfFichaRespostas(p, fichas, comPlano);
  };

  const lista = () => {
    const salas = turmas.filter((tt) => !turmaLista || tt.id === turmaLista).map((tt) => ({
      turma: tt.nome,
      professor: tt.professor ?? null,
      linhas: d.participacoes
        .filter((pt) => (pt.turma_id ?? "") === tt.id && pt.resposta === "sim" && (filtro === "todos_sim" || x.pago(pt.id)))
        .map((pt): LinhaLista => ({ aluno: nome(pt), turma: tt.nome, observacoes: [x.planoDe(pt), pt.observacoes].filter(Boolean).join(" · ") || null }))
        .sort((a, b) => a.aluno.localeCompare(b.aluno, "pt-BR")),
    })).filter((s) => s.linhas.length);
    if (!salas.length) return toast.info("Nenhum aluno nesse filtro.");
    pdfListaSala(p, salas, filtro === "todos_sim" ? "Todos os confirmados" : "Confirmados e pagos");
  };

  const planilha = (formato: "xlsx" | "csv") => {
    const linhas = d.participacoes
      .map((pt) => {
        const a = d.alunos.get(pt.aluno_id);
        const base: Record<string, string> = {
          Turma: x.turmaNome.get(pt.turma_id ?? "") ?? "",
          Matrícula: a?.matricula ?? "",
          Aluno: a?.nome ?? "",
          Responsável: a?.responsavel ?? "",
          Telefone: a?.telefone ?? "",
          Resposta: RESPOSTAS[pt.resposta],
          ...(comPlano ? { Plano: x.planoDe(pt) } : {}),
          "Data da resposta": pt.respondido_em ? data(pt.respondido_em) : "",
          "Por onde respondeu": pt.canal_resposta ? CANAIS_RESPOSTA[pt.canal_resposta] : "",
          "Respondido por": pt.respondido_por ?? "",
          Pagamento: pagamento(pt),
          "Motivo do Não": pt.motivo_nao ? MOTIVOS_NAO[pt.motivo_nao] : "",
          Observações: pt.observacoes ?? "",
        };
        if (pode.financeiroCompleto && pt.resposta === "sim") {
          const c = x.cobPorPart.get(pt.id);
          base["Valor"] = c?.valor != null ? String(c.valor).replace(".", ",") : "";
          base["Vencimento"] = data(c?.vencimento);
        }
        return base;
      })
      .sort((a, b) => a.Turma.localeCompare(b.Turma, "pt-BR", { numeric: true }) || a.Aluno.localeCompare(b.Aluno, "pt-BR"));
    exportar(nomeArquivo(t.nome, p.nome, p.data), linhas, formato, "Participantes");
  };

  const opcoesTurma = (
    <>
      <option value="">Todas as séries (uma por página)</option>
      {turmas.map((tt) => <option key={tt.id} value={tt.id}>{tt.nome}</option>)}
    </>
  );

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Listas e PDFs</DialogTitle>
          <DialogDescription>Para imprimir ou enviar. Tudo sai com os dados atualizados {t.do}.</DialogDescription>
        </DialogHeader>
        <section className="space-y-2 rounded-lg border p-3">
          <p className="font-semibold">Ficha de respostas por turma</p>
          <p className="text-sm text-muted-foreground">Cada aluno com a resposta (Sim, Não ou sem resposta){comPlano ? ", o plano escolhido" : ""}, a data, por onde respondeu e se já pagou.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select className="h-9" value={turmaFicha} onChange={(e) => setTurmaFicha(e.target.value)} aria-label="Série da ficha">{opcoesTurma}</Select>
            <Button variant="marca" size="sm" className="h-9" onClick={ficha}><FileDown /> Gerar PDF</Button>
          </div>
        </section>
        <section className="space-y-2 rounded-lg border p-3">
          <p className="font-semibold">Lista de presença</p>
          <p className="text-sm text-muted-foreground">Só confirmados, com colunas de ida e volta para marcar no dia.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select className="h-9" value={filtro} onChange={(e) => setFiltro(e.target.value as FiltroLista)} aria-label="Quem entra na lista">
              <option value="confirmados_pagos">Confirmados e pagos</option>
              <option value="todos_sim">Todos os confirmados</option>
            </Select>
            <Select className="h-9" value={turmaLista} onChange={(e) => setTurmaLista(e.target.value)} aria-label="Série da lista">{opcoesTurma}</Select>
            <Button variant="outline" size="sm" className="h-9" onClick={lista}><FileDown /> PDF</Button>
          </div>
        </section>
        <section className="space-y-2 rounded-lg border p-3">
          <p className="font-semibold">Planilha de respostas</p>
          <p className="text-sm text-muted-foreground">Todos os alunos com resposta{comPlano ? ", plano" : ""}, por onde respondeu e pagamento.</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => planilha("xlsx")}><Download /> Excel</Button>
            <Button variant="ghost" size="sm" onClick={() => planilha("csv")}>CSV</Button>
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}
