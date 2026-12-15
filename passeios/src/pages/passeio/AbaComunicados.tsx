import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Ban, CheckCircle2, Copy, FileDown, Plus, RefreshCw, RotateCcw, Save, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { db, mudou, useDados } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import type { PasseioQ } from "@/hooks/usePasseio";
import type { Comunicado, Passeio, PublicoDisparo } from "@/lib/types";
import { CHAVES_REGUA, comunicadoOficialPadrao, FASES, infoDisparo, perdeuSentido, reguaPadrao, textoLembretePadrao, type FaseRegua } from "@/lib/comunicados";
import { data, hojeISO, hora, moeda } from "@/lib/format";
import { FORMAS, PUBLICOS } from "@/lib/rotulos";
import { somenteLeitura } from "@/lib/passeio";
import { pdfTexto } from "@/lib/pdf";
import { uid } from "@/lib/utils";
import { Kpi, Vazio, useConfirmar } from "@/components/comum";
import { BadgeComunicado, copiar, LinhaDisparo, marcarEnviado } from "@/components/Disparos";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Campo, Input, Select, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { termos } from "@/lib/termos";

const PUBLICOS_FINANCEIRO: PublicoDisparo[] = ["sim", "emitidos_nao_pagos", "vencidos"];

function contextoIA(p: Passeio) {
  return {
    canal: "agenda digital da escola (Layers)",
    estilo: "persuasivo e voltado para venda, caloroso, com emojis nos títulos das seções (📅 🚌 🎒 🍽️ 👕 🚫 💰 ✅), frases curtas, destacando a experiência e o valor; manter todas as informações práticas do modelo_base",
    tipo: termos(p.tipo).nome,
    chamada: p.chamada, nao_permitido: p.nao_permitido, avisos: p.avisos,
    nome: p.nome, destino: p.destino, objetivo: p.objetivo, data: data(p.data), saida: hora(p.hora_saida), retorno: hora(p.hora_retorno),
    programacao: p.programacao, embarque: p.local_embarque, valor: p.gratuito ? "Gratuito para os alunos" : moeda(p.valor_final), valor_inclui: p.valor_inclui,
    formas_pagamento: p.formas_pagamento.map((f) => FORMAS[f]), parcelas_max: p.parcelas_max,
    prazo_confirmacao: data(p.prazo_confirmacao), vencimento: data(p.vencimento_pagamento), o_que_levar: p.o_que_levar, uniforme: p.uniforme,
    lanche: p.lanche_incluso ? `incluso${p.lanche_obs ? ` (${p.lanche_obs})` : ""}` : `não incluso${p.lanche_obs ? ` (${p.lanche_obs})` : ""}`,
    politica_cancelamento: p.politica_cancelamento, contato: p.contato_responsavel,
  };
}

function lerJson(t: string | null): Record<string, string> | null {
  if (!t) return null;
  try {
    return JSON.parse(t.replace(/^```(json)?/m, "").replace(/```$/m, "").trim());
  } catch {
    return null;
  }
}

/** O que falta no cadastro do passeio para o comunicado sair completo. */
function pendenciasComunicado(p: Passeio): string[] {
  const f: string[] = [];
  if (p.valor_final == null && !p.gratuito) f.push("Valor final (Direção, na Precificação)");
  if (!p.chamada && !p.objetivo) f.push("Frase de impacto ou apresentação");
  if (!p.valor_inclui && !p.gratuito) f.push("O que o valor inclui");
  if (!p.prazo_confirmacao) f.push("Prazo de confirmação");
  if (!p.vencimento_pagamento && !p.gratuito) f.push("Vencimento do pagamento");
  if (!p.local_embarque) f.push("Local de embarque");
  if (!p.o_que_levar) f.push("O que levar");
  if (!p.contato_responsavel) f.push("Contato para dúvidas");
  return f;
}

export function AbaComunicados({ q }: { q: PasseioQ }) {
  const d = q.dados!;
  const x = q.derivados!;
  const p = d.passeio;
  const t = termos(p.tipo);
  const { pode } = useAuth();
  const leitura = somenteLeitura(p);
  const { confirmar, dialogo } = useConfirmar();
  const perfis = useDados(async () => db.select("profiles"));
  const nomeUsuario = (id: string | null) => perfis.dados?.find((u) => u.id === id)?.nome.split(" ")[0] ?? "—";
  const oficial = d.comunicados.find((c) => c.chave === "oficial");
  const lembretes = d.comunicados.filter((c) => c.chave !== "oficial");
  const [editando, setEditando] = useState<Comunicado | "novo" | null>(null);
  const [gerando, setGerando] = useState(false);
  const hoje = hojeISO();

  const podeEditar = (c: Pick<Comunicado, "publico">) => !leitura && (pode.editarPedagogico || (pode.financeiro && PUBLICOS_FINANCEIRO.includes(c.publico)));

  const porFase = useMemo(() => {
    const g: Record<FaseRegua, Comunicado[]> = { adesao: [], cobranca: [], logistica: [], pos: [] };
    for (const c of lembretes) g[infoDisparo(c).fase].push(c);
    for (const k of Object.keys(g) as FaseRegua[]) g[k].sort((a, b) => (a.data_prevista ?? "").localeCompare(b.data_prevista ?? "") || a.ordem - b.ordem);
    return g;
  }, [lembretes]);

  const abertos = d.comunicados.filter((c) => c.status === "rascunho" || c.status === "aprovado");
  const semSentido = abertos.filter((c) => perdeuSentido(c, p, hoje));
  const dispensaveis = semSentido.filter((c) => c.chave !== "oficial");
  const dispensarSemSentido = async () => {
    try {
      for (const c of dispensaveis) await db.dispensarComunicado(c.id);
      toast.success(`${dispensaveis.length} aviso(s) dispensado(s). Só a cobrança continua.`);
    } catch (e) {
      toast.error((e as Error).message);
    }
    mudou();
  };
  const atrasados = abertos.filter((c) => c.data_prevista && c.data_prevista < hoje && !semSentido.includes(c)).length;
  const deHoje = abertos.filter((c) => c.data_prevista === hoje).length;
  const proximo = abertos.filter((c) => c.data_prevista && c.data_prevista > hoje && !semSentido.includes(c)).sort((a, b) => a.data_prevista!.localeCompare(b.data_prevista!))[0];

  const gerarOficial = async (comIA: boolean) => {
    if (oficial && oficial.status !== "rascunho" && !(await confirmar("Substituir o texto do comunicado?", { descricao: "O comunicado voltará para rascunho e precisará de nova aprovação da Direção.", acao: "Substituir" }))) return;
    setGerando(true);
    try {
      const padrao = comunicadoOficialPadrao(p);
      const ia = comIA ? lerJson(await db.ia("comunicado_oficial", { ...contextoIA(p), modelo_base: padrao.texto })) : null;
      const texto = ia?.texto ? ia.texto.trim() : padrao.texto;
      const t = { titulo: ia?.titulo || padrao.titulo, texto };
      if (oficial) await db.update("comunicados", { id: oficial.id }, { ...t, status: "rascunho" });
      else await db.insert("comunicados", [{ passeio_id: p.id, chave: "oficial", publico: "todos", ordem: 0, data_prevista: hoje, ...t }]);
      toast.success(ia ? "Comunicado redigido pela IA." : comIA ? "IA indisponível: comunicado gerado pelo modelo padrão." : "Modelo padrão aplicado.");
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGerando(false);
    }
  };

  const gerarRegua = async () => {
    const abertura = oficial?.data_prevista ?? hoje;
    // Régua gerada depois da data: só entra o que ainda faz sentido (a cobrança).
    const itens = reguaPadrao(p, abertura).filter((i) => i.chave !== "oficial" && !perdeuSentido(i, p, hoje));
    const existentes = new Map(lembretes.map((l) => [l.chave, l]));
    try {
      // Com a régua já criada, lembretes excluídos não voltam: só as datas são recalculadas.
      const novos = lembretes.length ? [] : itens.filter((i) => !existentes.has(i.chave));
      if (novos.length) {
        await db.insert("comunicados", novos.map((i) => ({ passeio_id: p.id, chave: i.chave, titulo: i.titulo, publico: i.publico, data_prevista: i.data_prevista, ordem: i.ordem, texto: textoLembretePadrao(i.chave, p) })));
      }
      // Lembretes de versões antigas da régua que ainda não foram enviados saem (personalizados ficam).
      const antigos = lembretes.filter((l) => !CHAVES_REGUA.includes(l.chave) && !l.chave.startsWith("extra") && l.status !== "enviado");
      if (antigos.length) await db.remove("comunicados", { id: antigos.map((l) => l.id) });
      let atualizados = 0;
      for (const i of itens) {
        const e = existentes.get(i.chave);
        if (e && (e.status === "rascunho" || e.status === "aprovado") && e.data_prevista !== i.data_prevista) {
          await db.update("comunicados", { id: e.id }, { data_prevista: i.data_prevista });
          atualizados++;
        }
      }
      toast.success(novos.length ? `Régua criada com ${novos.length} lembrete(s).` : atualizados ? `${atualizados} data(s) recalculada(s) pelo calendário ${t.do}.` : `A régua já está de acordo com as datas ${t.do}.`);
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const pend = pendenciasComunicado(p);

  return (
    <div className="space-y-6">
      {dialogo}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Kpi rotulo="Para enviar hoje" valor={deHoje} destaque={deHoje ? "amarelo" : undefined} />
        <Kpi rotulo="Atrasados" valor={atrasados} destaque={atrasados ? "vermelho" : "verde"} />
        <Kpi rotulo="Enviados" valor={d.comunicados.filter((c) => c.status === "enviado").length} detalhe={`${d.comunicados.filter((c) => c.status === "dispensado").length} dispensado(s)`} />
        <Kpi rotulo="Próximo disparo" valor={proximo ? data(proximo.data_prevista) : "—"} detalhe={proximo?.titulo} />
      </div>

      {/* Comunicado oficial */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">Comunicado oficial {oficial && <BadgeComunicado c={oficial} />}</CardTitle>
            <CardDescription>Texto para a agenda digital. Responder SIM vale como autorização. Fluxo: rascunho → aprovado pela Direção → enviado.</CardDescription>
          </div>
          {!leitura && pode.editarPedagogico && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => gerarOficial(false)} disabled={gerando}><RotateCcw /> {oficial ? "Refazer pelo modelo" : "Gerar pelo modelo"}</Button>
              <Button variant="marca" size="sm" onClick={() => gerarOficial(true)} disabled={gerando}><Sparkles /> {gerando ? "Redigindo…" : "Redigir com IA"}</Button>
            </div>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {pend.length > 0 && (
            <div className="flex gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">Para o comunicado sair completo, preencha no cadastro {t.do}:</p>
                <p>{pend.join(" · ")}</p>
                {pode.editarPedagogico && !leitura && <Link to={`/passeios/${p.id}/editar`} className="mt-1 inline-block font-medium underline">Editar {t.nome}</Link>}
              </div>
            </div>
          )}
          {!oficial ? (
            <Vazio titulo="Comunicado ainda não gerado" descricao="Modelo persuasivo com data, saída e retorno, o que levar, alimentação, roupa, o que não é permitido, investimento, pagamento e confirmação (responder SIM ou NÃO)." />
          ) : (
            <EditorOficial c={oficial} p={p} podeEditar={podeEditar(oficial)} direcao={pode.direcao} />
          )}
        </CardContent>
      </Card>

      {/* Régua */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">Régua de lembretes</h2>
            <p className="text-sm text-muted-foreground">Calculada pelas datas {t.do}. Cada lembrete vai só para quem ainda precisa agir, e o sistema registra quem enviou e quando.</p>
          </div>
          {!leitura && (
            <div className="flex flex-wrap gap-2">
              {pode.editarPedagogico && <Button variant="outline" size="sm" onClick={gerarRegua}><RefreshCw /> {lembretes.length ? "Recalcular datas" : "Gerar régua"}</Button>}
              {pode.editarPedagogico && <Button variant="outline" size="sm" onClick={() => setEditando("novo")}><Plus /> Lembrete personalizado</Button>}
              {dispensaveis.length > 0 && <Button variant="outline" size="sm" onClick={dispensarSemSentido}><Ban /> Dispensar os que não precisam mais ({dispensaveis.length})</Button>}
            </div>
          )}
        </div>
        {!lembretes.length && <Vazio titulo="Régua ainda não gerada" descricao={`7 dias após o comunicado, último dia de respostas, último dia para pagar, pagamento atrasado, orientações finais e orientações do dia ${t.do}.`} />}
        {(Object.keys(FASES) as FaseRegua[]).filter((f) => porFase[f].length).map((f) => (
          <div key={f} className="space-y-2">
            <div className="flex items-baseline gap-2 pt-2">
              <h3 className="text-sm font-semibold uppercase tracking-wide">{FASES[f].titulo}</h3>
              <span className="text-xs text-muted-foreground">{FASES[f].descricao}</span>
            </div>
            {porFase[f].map((c) => (
              <LinhaDisparo
                key={c.id} c={c} participacoes={d.participacoes} statusDe={x.statusDe} alunos={d.alunos} turmaNome={x.turmaNome}
                nomePasseio={p.nome} passeio={p} nomeUsuario={nomeUsuario} onEditar={podeEditar(c) ? () => setEditando(c) : undefined}
                podeExcluir={!leitura && pode.editarPedagogico}
              />
            ))}
          </div>
        ))}
      </section>

      {editando && <EditarLembrete c={editando === "novo" ? null : editando} p={p} financeiroSo={!pode.editarPedagogico} onFechar={() => setEditando(null)} />}
    </div>
  );
}

function EditorOficial({ c, p, podeEditar, direcao }: { c: Comunicado; p: Passeio; podeEditar: boolean; direcao: boolean }) {
  const [titulo, setTitulo] = useState(c.titulo);
  const [texto, setTexto] = useState(c.texto);
  const [dataEnvio, setDataEnvio] = useState(c.data_prevista ?? "");
  useEffect(() => { setTitulo(c.titulo); setTexto(c.texto); setDataEnvio(c.data_prevista ?? ""); }, [c]);
  const sujo = titulo !== c.titulo || texto !== c.texto || dataEnvio !== (c.data_prevista ?? "");
  const bloqueado = !podeEditar || c.status === "enviado";

  const salvar = async () => {
    try {
      await db.update("comunicados", { id: c.id }, { titulo, texto, data_prevista: dataEnvio || null });
      toast.success(c.status === "aprovado" && !direcao && texto !== c.texto ? "Salvo. O texto mudou e voltou para rascunho (precisa de nova aprovação)." : "Comunicado salvo.");
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const aprovar = async () => {
    try {
      await db.update("comunicados", { id: c.id }, { status: "aprovado" });
      toast.success("Comunicado aprovado. Já pode ser enviado pela agenda digital.");
      mudou();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
        <Campo rotulo="Título"><Input value={titulo} disabled={bloqueado} onChange={(e) => setTitulo(e.target.value)} /></Campo>
        <Campo rotulo="Data de envio"><Input type="date" value={dataEnvio} disabled={bloqueado} onChange={(e) => setDataEnvio(e.target.value)} /></Campo>
      </div>
      <Campo rotulo={`Texto para a agenda digital · ${texto.length} caracteres`}>
        <Textarea rows={24} value={texto} disabled={bloqueado} onChange={(e) => setTexto(e.target.value)} className="leading-relaxed" />
      </Campo>
      <div className="flex flex-wrap items-center gap-2">
        {!bloqueado && <Button size="sm" variant="outline" disabled={!sujo} onClick={salvar}><Save /> Salvar</Button>}
        <Button size="sm" variant="outline" onClick={() => copiar(texto)}><Copy /> Copiar texto</Button>
        <Button size="sm" variant="outline" onClick={() => pdfTexto(titulo, [`${p.destino} · ${data(p.data)}`], texto, `comunicado_${p.nome}.pdf`.replace(/\s+/g, "_"))}><FileDown /> PDF</Button>
        <span className="flex-1" />
        {direcao && c.status === "rascunho" && <Button size="sm" variant="marca" disabled={sujo} onClick={aprovar}><CheckCircle2 /> Aprovar</Button>}
        {c.status === "aprovado" && <Button size="sm" variant="ok" disabled={sujo} onClick={() => marcarEnviado(c)}><CheckCircle2 /> Marcar como enviado</Button>}
        {c.status === "rascunho" && !direcao && <span className="text-xs text-muted-foreground">Aguardando aprovação da Direção.</span>}
      </div>
    </div>
  );
}

function EditarLembrete({ c, p, financeiroSo, onFechar }: { c: Comunicado | null; p: Passeio; financeiroSo: boolean; onFechar: () => void }) {
  const publicosPermitidos = (Object.keys(PUBLICOS) as PublicoDisparo[]).filter((k) => k !== "sem_autorizacao" && (!financeiroSo || PUBLICOS_FINANCEIRO.includes(k)));
  const [titulo, setTitulo] = useState(c?.titulo ?? "");
  const [publico, setPublico] = useState<PublicoDisparo>(c?.publico ?? publicosPermitidos[0]);
  const [dataPrev, setDataPrev] = useState(c?.data_prevista ?? hojeISO());
  const [texto, setTexto] = useState(c?.texto ?? "Queridas famílias,\n\n\n\nAtenciosamente,\nCoordenação Pedagógica – Colégio Nova Meta");
  const [gerando, setGerando] = useState(false);
  const padrao = c ? textoLembretePadrao(c.chave, p) : null;

  const reescrever = async () => {
    setGerando(true);
    const r = lerJson(await db.ia("lembrete", { tipo: titulo, publico: PUBLICOS[publico], passeio: contextoIA(p), texto_atual: texto }));
    if (r?.texto) setTexto(r.texto);
    else toast.info("IA indisponível no momento. Edite o texto manualmente.");
    setGerando(false);
  };
  const salvar = async () => {
    if (!titulo.trim() || !texto.trim()) return toast.error("Preencha título e texto.");
    try {
      if (c) await db.update("comunicados", { id: c.id }, { titulo, publico, data_prevista: dataPrev || null, texto });
      else await db.insert("comunicados", [{ passeio_id: p.id, chave: `extra-${uid().slice(0, 8)}`, titulo, publico, data_prevista: dataPrev || null, texto, ordem: 99 }]);
      toast.success("Lembrete salvo.");
      mudou();
      onFechar();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{c ? "Editar lembrete" : "Novo lembrete personalizado"}</DialogTitle>
          <DialogDescription>O texto será copiado para a agenda digital. A lista de destinatários é calculada na hora do envio.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Título" className="sm:col-span-2"><Input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Mudança no horário de retorno" /></Campo>
          <Campo rotulo="Data de envio"><Input type="date" value={dataPrev} onChange={(e) => setDataPrev(e.target.value)} /></Campo>
          <Campo rotulo="Para quem">
            <Select value={publico} onChange={(e) => setPublico(e.target.value as PublicoDisparo)}>
              {publicosPermitidos.map((k) => <option key={k} value={k}>{PUBLICOS[k]}</option>)}
            </Select>
          </Campo>
        </div>
        <Campo rotulo="Texto"><Textarea rows={12} value={texto} onChange={(e) => setTexto(e.target.value)} className="leading-relaxed" /></Campo>
        <DialogFooter>
          {padrao && <Button variant="ghost" onClick={() => setTexto(padrao)}><RotateCcw /> Texto padrão</Button>}
          <Button variant="outline" onClick={reescrever} disabled={gerando}><Sparkles /> {gerando ? "Reescrevendo…" : "Melhorar com IA"}</Button>
          <Button onClick={salvar}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
