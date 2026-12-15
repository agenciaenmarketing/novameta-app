import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { db, mudou, useDados } from "@/data";
import { useAuth } from "@/auth/AuthContext";
import type { FormaPagamento, Passeio, Plano, TipoAtividade } from "@/lib/types";
import { FORMAS, SEGMENTOS } from "@/lib/rotulos";
import { somenteLeitura } from "@/lib/passeio";
import { termos, TIPOS_ATIVIDADE } from "@/lib/termos";
import { comunicadosIniciais } from "@/lib/comunicados";
import { hojeISO } from "@/lib/format";
import { Plus, Trash2, X } from "lucide-react";
import { CHAVE_SIMULACAO, type Simulacao } from "./Simulador";
import { Cabecalho, Carregando, Erro } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Campo, Checkbox, Input, Textarea } from "@/components/ui/input";

type Form = Omit<Passeio, "id" | "status" | "valor_final" | "aprendizados" | "fechado_em">;

const VAZIO: Form = {
  tipo: "passeio", tags: [], chamada: "", nao_permitido: "", avisos: "",
  nome: "", destino: "", objetivo: "", data: "", hora_saida: "07:30", hora_retorno: "17:00", local_embarque: "Portão principal do colégio",
  programacao: "", valor_inclui: "", politica_cancelamento: "",
  prazo_confirmacao: "", vencimento_pagamento: "", formas_pagamento: ["pix", "boleto"], parcelas_max: 1, o_que_levar: "", uniforme: "Uniforme do colégio",
  lanche_incluso: false, lanche_obs: "", contato_responsavel: "", meta_adesao: 80, minimo_alunos: 0, gratuito: false, sem_custo: false,
};

type PlanoForm = Pick<Plano, "nome" | "descricao" | "dias"> & { id?: string };

/** Sugestões de planos por categoria (o curso de férias costuma ter semanal/quinzenal/mensal). */
const PLANOS_SUGERIDOS: PlanoForm[] = [
  { nome: "Semanal", descricao: "5 dias", dias: 5 },
  { nome: "Quinzenal", descricao: "10 dias", dias: 10 },
  { nome: "Mensal", descricao: "20 dias", dias: 20 },
];

export default function PasseioForm() {
  const { id } = useParams();
  const nav = useNavigate();
  const { pode } = useAuth();
  const { dados, carregando, erro } = useDados(async () => {
    const [turmas, alunos] = await Promise.all([db.select("turmas", { ativo: true }), db.select("alunos", { ativo: true })]);
    const passeio = id ? (await db.select("passeios", { id }))[0] : null;
    const pts = id ? await db.select("passeio_turmas", { passeio_id: id }) : [];
    const planos = id ? (await db.select("planos", { passeio_id: id })).sort((a, b) => a.ordem - b.ordem) : [];
    const tagsUsadas = [...new Set((await db.select("passeios")).flatMap((p) => p.tags ?? []))].sort();
    const cont = new Map<string, number>();
    alunos.forEach((a) => a.turma_id && cont.set(a.turma_id, (cont.get(a.turma_id) ?? 0) + 1));
    return { turmas: turmas.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")), passeio, turmasSel: pts.map((p) => p.turma_id), cont, planos, tagsUsadas };
  }, [id]);
  const [f, setF] = useState<Form>(VAZIO);
  const [turmasSel, setTurmasSel] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [planos, setPlanos] = useState<PlanoForm[]>([]);
  const [novaTag, setNovaTag] = useState("");

  // Vindo do Simulador de preço: já traz nome e séries.
  const [simulacao] = useState<Simulacao | null>(() => {
    if (id) return null;
    try {
      const s = sessionStorage.getItem(CHAVE_SIMULACAO);
      return s ? (JSON.parse(s) as Simulacao) : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    if (simulacao) {
      if (simulacao.nome) setF((x) => ({ ...x, nome: simulacao.nome }));
      setTurmasSel(simulacao.turmas);
      if (simulacao.formas?.length) setF((x) => ({ ...x, formas_pagamento: simulacao.formas! }));
    }
  }, [simulacao]);

  useEffect(() => {
    if (dados?.passeio) {
      const { id: _i, status: _s, valor_final: _v, aprendizados: _a, fechado_em: _f, created_at: _c, ...resto } = dados.passeio as Passeio & { created_at?: string };
      setPlanos(dados.planos.map((x) => ({ id: x.id, nome: x.nome, descricao: x.descricao, dias: x.dias })));
      setF({ ...VAZIO, ...resto, tags: resto.tags ?? [], tipo: (resto.tipo as string) === "evento" ? "evento_pedagogico" : resto.tipo, hora_saida: resto.hora_saida?.slice(0, 5) ?? null, hora_retorno: resto.hora_retorno?.slice(0, 5) ?? null });
      setTurmasSel(dados.turmasSel);
    }
  }, [dados]);

  if (!pode.editarPedagogico) return <Erro msg="Somente Coordenação e Direção criam ou editam eventos." />;
  if (carregando) return <Carregando />;
  if (erro) return <Erro msg={erro} />;
  if (dados?.passeio && somenteLeitura(dados.passeio)) return <Erro msg="Encerrado: somente leitura." />;

  const t = termos(f.tipo);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));
  const toggleForma = (fp: FormaPagamento) => set("formas_pagamento", f.formas_pagamento.includes(fp) ? f.formas_pagamento.filter((x) => x !== fp) : [...f.formas_pagamento, fp]);
  const viagem = f.tipo === "passeio";
  const addTag = (tag: string) => {
    const v = tag.trim().toLowerCase();
    if (v && !f.tags.includes(v)) set("tags", [...f.tags, v]);
    setNovaTag("");
  };
  const setPlano = (i: number, patch: Partial<PlanoForm>) => setPlanos((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const elegiveis = turmasSel.reduce((s, t) => s + (dados?.cont.get(t) ?? 0), 0);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!turmasSel.length) return toast.error("Selecione ao menos uma turma participante.");
    if (!f.gratuito && !f.formas_pagamento.length) return toast.error("Selecione ao menos uma forma de pagamento.");
    if (f.prazo_confirmacao && f.prazo_confirmacao > f.data) return toast.error(`O prazo de confirmação deve ser antes ${t.do}.`);
    const planosOk = f.gratuito ? [] : planos.filter((x) => x.nome.trim());
    if (new Set(planosOk.map((x) => x.nome.trim().toLowerCase())).size !== planosOk.length) return toast.error("Há planos com o mesmo nome.");
    setSalvando(true);
    try {
      const campos = {
        ...f,
        objetivo: f.objetivo || null, local_embarque: f.local_embarque || null, prazo_confirmacao: f.prazo_confirmacao || null,
        vencimento_pagamento: f.vencimento_pagamento || null, o_que_levar: f.o_que_levar || null, uniforme: f.uniforme || null,
        lanche_obs: f.lanche_obs || null, chamada: f.chamada || null, nao_permitido: f.nao_permitido || null, avisos: f.avisos || null, programacao: f.programacao || null, valor_inclui: f.valor_inclui || null, politica_cancelamento: f.politica_cancelamento || null, contato_responsavel: f.contato_responsavel || null, hora_saida: f.hora_saida || null, hora_retorno: f.hora_retorno || null,
        parcelas_max: Number(f.parcelas_max) || 1, meta_adesao: Number(f.meta_adesao) || 0, minimo_alunos: Number(f.minimo_alunos) || 0,
        gratuito: !!f.gratuito, sem_custo: !!f.gratuito && !!f.sem_custo,
        ...(f.gratuito ? { vencimento_pagamento: null } : {}),
      };
      let pid = id;
      if (id) {
        await db.update("passeios", { id }, campos);
        const antes = new Set(dados?.turmasSel);
        const remover = [...antes].filter((t) => !turmasSel.includes(t));
        const adicionar = turmasSel.filter((t) => !antes.has(t));
        if (remover.length) {
          await db.remove("passeio_turmas", { passeio_id: id, turma_id: remover });
          // Remove pendentes das turmas retiradas; quem já respondeu fica (histórico).
          await db.remove("participacoes", { passeio_id: id, turma_id: remover, resposta: "pendente" });
        }
        if (adicionar.length) await db.insert("passeio_turmas", adicionar.map((t) => ({ passeio_id: id, turma_id: t })));
      } else {
        const [novo] = await db.insert("passeios", [{ ...campos, status: "precificacao" }]); // já nasce em precificação
        pid = novo.id;
        await db.insert("passeio_turmas", turmasSel.map((t) => ({ passeio_id: pid!, turma_id: t })));
      }
      // Planos: grava novos/alterados e remove os apagados (quem escolheu um plano apagado volta a "sem plano").
      const antigos = new Set(dados?.planos.map((x) => x.id));
      const ficam = new Set(planosOk.filter((x) => x.id).map((x) => x.id!));
      const apagar = [...antigos].filter((x) => !ficam.has(x));
      if (apagar.length) await db.remove("planos", { id: apagar });
      for (const [ordem, pl] of planosOk.entries()) {
        const linha = { nome: pl.nome.trim(), descricao: pl.descricao?.trim() || null, dias: Math.max(1, Number(pl.dias) || 1), ordem };
        if (pl.id) await db.update("planos", { id: pl.id }, linha);
        else await db.insert("planos", [{ ...linha, passeio_id: pid! }]);
      }
      // Evento novo já nasce com o comunicado oficial e a régua de lembretes (rascunhos).
      if (!id) {
        const [criado] = await db.select("passeios", { id: pid! });
        const pls = await db.select("planos", { passeio_id: pid! });
        await db.insert("comunicados", comunicadosIniciais(criado, hojeISO(), pls));
      }
      const n = await db.gerarParticipacoes(pid!);
      // Direção: leva os custos e premissas do simulador para a precificação do passeio.
      if (!id && pode.direcao && simulacao) {
        await db.insert("custos_passeio", simulacao.custos.filter((c) => c.categoria.trim()).map(({ id: _i, ...c }) => ({ ...c, passeio_id: pid! })));
        await db.upsert("parametros_precificacao", [{ ...simulacao.params, mix_pagamento: [], passeio_id: pid! }], "passeio_id");
        try { sessionStorage.removeItem(CHAVE_SIMULACAO); } catch { /* */ }
      }
      toast.success(id ? `${t.Nome} atualizado${n ? ` · ${n} aluno(s) incluído(s)` : ""}.` : `${t.Nome} criado com ${n} aluno(s) pendente(s).`);
      mudou();
      // A Direção cai direto na precificação do passeio novo.
      nav(!id && pode.direcao && !(f.gratuito && f.sem_custo) ? `/passeios/${pid}?aba=precificacao` : `/passeios/${pid}`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={salvar} className="space-y-4">
      <Cabecalho titulo={id ? `Editar ${t.nome}` : `Novo evento`} descricao="Ao salvar, cada aluno ativo das séries selecionadas entra como Pendente." />
      <div className="flex flex-wrap gap-1 rounded-lg border bg-card p-1" role="radiogroup" aria-label="Categoria">
        {(Object.keys(TIPOS_ATIVIDADE) as TipoAtividade[]).map((tp) => (
          <button key={tp} type="button" role="radio" aria-checked={f.tipo === tp} onClick={() => set("tipo", tp)}
            className={`rounded-md px-4 py-2 text-sm font-semibold transition-colors ${f.tipo === tp ? "bg-marca-amarelo text-marca-grafite" : "text-muted-foreground hover:bg-muted"}`}>
            {termos(tp).emoji} {TIPOS_ATIVIDADE[tp]}
          </button>
        ))}
      </div>
      <Card>
        <CardHeader><CardTitle>Dados gerais</CardTitle><CardDescription>O que é {t.o} e por que ele acontece.</CardDescription></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo rotulo={`Nome ${t.do} *`} className="sm:col-span-2"><Input required value={f.nome} onChange={(e) => set("nome", e.target.value)} /></Campo>
          <Campo rotulo={viagem ? "Destino *" : "Local *"} className="sm:col-span-2"><Input required value={f.destino} onChange={(e) => set("destino", e.target.value)} /></Campo>
          <Campo rotulo="Frase de impacto" ajuda="Abre o comunicado. Ex.: Um dia de muita diversão, aventura e momentos inesquecíveis!" className="sm:col-span-2 lg:col-span-4">
            <Input value={f.chamada ?? ""} onChange={(e) => set("chamada", e.target.value)} />
          </Campo>
          <Campo rotulo="Apresentação / objetivo" ajuda="Parágrafo de abertura do comunicado: por que vale a pena participar." className="sm:col-span-2 lg:col-span-4"><Textarea value={f.objetivo ?? ""} onChange={(e) => set("objetivo", e.target.value)} /></Campo>
          <Campo rotulo="Etiquetas" ajuda="Opcional. Ajudam a filtrar no painel (ex.: fim de ano, férias, fund1). O ano já é filtrado pela data." className="sm:col-span-2 lg:col-span-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {f.tags.map((tg) => (
                <span key={tg} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium">
                  #{tg}<button type="button" aria-label={`Remover ${tg}`} onClick={() => set("tags", f.tags.filter((x) => x !== tg))}><X className="h-3 w-3" /></button>
                </span>
              ))}
              <Input className="h-8 w-44" list="tags-usadas" placeholder="Nova etiqueta + Enter" value={novaTag} onChange={(e) => setNovaTag(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addTag(novaTag); } }} onBlur={() => novaTag && addTag(novaTag)} />
              <datalist id="tags-usadas">{dados?.tagsUsadas.filter((x) => !f.tags.includes(x)).map((x) => <option key={x} value={x} />)}</datalist>
            </div>
          </Campo>
        </CardContent>
      </Card>

      {!f.gratuito && <Card>
        <CardHeader>
          <CardTitle>Planos de participação</CardTitle>
          <CardDescription>
            Opcional. Use quando a família escolhe uma opção ao responder SIM (ex.: curso de férias semanal, quinzenal ou mensal).
            Cada plano tem preço próprio, definido pela Direção na Precificação. Sem planos, vale um valor único.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {planos.map((pl, i) => (
            <div key={pl.id ?? i} className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_110px_auto]">
              <Campo rotulo={i ? "" : "Nome do plano"}><Input value={pl.nome} onChange={(e) => setPlano(i, { nome: e.target.value })} placeholder="Ex.: Semanal" /></Campo>
              <Campo rotulo={i ? "" : "Descrição (aparece no comunicado)"}><Input value={pl.descricao ?? ""} onChange={(e) => setPlano(i, { descricao: e.target.value })} placeholder="Ex.: 5 dias" /></Campo>
              <Campo rotulo={i ? "" : "Dias"} ajuda={i ? undefined : "Usado no custo por dia"}><Input type="number" min={1} value={pl.dias} onChange={(e) => setPlano(i, { dias: Number(e.target.value) })} /></Campo>
              <Button type="button" variant="ghost" size="icon" aria-label="Remover plano" onClick={() => setPlanos((l) => l.filter((_, j) => j !== i))}><Trash2 /></Button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setPlanos((l) => [...l, { nome: "", descricao: "", dias: 1 }])}><Plus /> Adicionar plano</Button>
            {!planos.length && <Button type="button" variant="ghost" size="sm" onClick={() => setPlanos(PLANOS_SUGERIDOS.map((x) => ({ ...x })))}>Usar semanal / quinzenal / mensal</Button>}
          </div>
        </CardContent>
      </Card>}

      <Card>
        <CardHeader><CardTitle>Data, horários e roteiro</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo rotulo="Data *"><Input type="date" required value={f.data} onChange={(e) => set("data", e.target.value)} /></Campo>
          <Campo rotulo={viagem ? "Saída do colégio" : "Início"}><Input type="time" value={f.hora_saida ?? ""} onChange={(e) => set("hora_saida", e.target.value)} /></Campo>
          <Campo rotulo={viagem ? "Retorno ao colégio" : "Término"}><Input type="time" value={f.hora_retorno ?? ""} onChange={(e) => set("hora_retorno", e.target.value)} /></Campo>
          <Campo rotulo={viagem ? "Local de embarque" : "Local de encontro"}><Input value={f.local_embarque ?? ""} onChange={(e) => set("local_embarque", e.target.value)} /></Campo>
          <Campo rotulo="Programação do dia" ajuda="Ex.: 07h30 saída · 09h00 chegada e visita monitorada · 12h00 lanche · 15h30 retorno" className="sm:col-span-2 lg:col-span-4">
            <Textarea value={f.programacao ?? ""} onChange={(e) => set("programacao", e.target.value)} />
          </Campo>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Séries participantes</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {dados?.turmas.map((t) => (
              <label key={t.id} className="flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm hover:bg-muted/40">
                <Checkbox checked={turmasSel.includes(t.id)} onChange={(v) => setTurmasSel(v ? [...turmasSel, t.id] : turmasSel.filter((x) => x !== t.id))} />
                <span className="font-medium">{t.nome}</span>
                <span className="ml-auto text-xs text-muted-foreground">{SEGMENTOS[t.segmento]} · {dados.cont.get(t.id) ?? 0}</span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{elegiveis} aluno(s) elegíveis. Alunos avulsos podem ser incluídos depois, no controle pedagógico.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Prazos e pagamento</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Campo rotulo="Cobrança" className="sm:col-span-2 lg:col-span-4">
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="cobranca" checked={!f.gratuito} onChange={() => set("gratuito", false)} /> Pago pelas famílias</label>
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="cobranca" checked={!!f.gratuito} onChange={() => set("gratuito", true)} /> Gratuito para os alunos</label>
              </div>
              {f.gratuito && (
                <div className="rounded-md border bg-muted/30 p-3 text-sm">
                  <label className="flex items-center gap-2 font-medium"><Checkbox checked={!!f.sem_custo} onChange={(v) => set("sem_custo", v)} /> Sem custo para o colégio</label>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {f.sem_custo
                      ? "Nada a lançar no financeiro (ex.: aula aberta de futebol)."
                      : "O colégio paga os custos: a Direção lança os gastos na aba Precificação e eles entram no fechamento e no DRE."}
                    {" "}Não há cobrança das famílias e a adesão abre direto, sem precificação.
                  </p>
                </div>
              )}
            </div>
          </Campo>
          <Campo rotulo="Prazo de confirmação"><Input type="date" value={f.prazo_confirmacao ?? ""} onChange={(e) => set("prazo_confirmacao", e.target.value)} /></Campo>
          {!f.gratuito && <>
          <Campo rotulo="Vencimento do pagamento"><Input type="date" value={f.vencimento_pagamento ?? ""} onChange={(e) => set("vencimento_pagamento", e.target.value)} /></Campo>
          <Campo rotulo="Parcelamento máximo"><Input type="number" min={1} max={12} value={f.parcelas_max} onChange={(e) => set("parcelas_max", Number(e.target.value))} /></Campo>
          <div />
          <Campo rotulo="Formas de pagamento aceitas" className="sm:col-span-2 lg:col-span-4">
            <div className="flex flex-wrap gap-3">
              {(Object.keys(FORMAS) as FormaPagamento[]).map((fp) => (
                <label key={fp} className="flex items-center gap-2 text-sm"><Checkbox checked={f.formas_pagamento.includes(fp)} onChange={() => toggleForma(fp)} /> {FORMAS[fp]}</label>
              ))}
            </div>
          </Campo>
          </>}
          {f.gratuito && <div className="hidden lg:col-span-3 lg:block" />}
          <Campo rotulo="Meta de adesão (%)"><Input type="number" min={0} max={100} value={f.meta_adesao} onChange={(e) => set("meta_adesao", Number(e.target.value))} /></Campo>
          <Campo rotulo="Mínimo de alunos"><Input type="number" min={0} value={f.minimo_alunos} onChange={(e) => set("minimo_alunos", Number(e.target.value))} /></Campo>
          {!f.gratuito && <>
          <p className="self-end text-xs text-muted-foreground sm:col-span-2">O valor {t.do} é definido pela Direção na Precificação.</p>
          <Campo rotulo="O que o valor inclui" ajuda="Um item por linha. Ex.: Transporte de ônibus / Ingresso para o parque." className="sm:col-span-2 lg:col-span-4">
            <Input value={f.valor_inclui ?? ""} onChange={(e) => set("valor_inclui", e.target.value)} />
          </Campo>
          </>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Orientações às famílias</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <p className="text-sm text-muted-foreground sm:col-span-2">Escreva <strong>um item por linha</strong>: no comunicado cada linha vira um tópico com marcador.</p>
          <Campo rotulo="Não esquecer (o que levar)"><Textarea rows={5} value={f.o_que_levar ?? ""} onChange={(e) => set("o_que_levar", e.target.value)} placeholder={"Chinelo\nToalha\nProtetor solar"} /></Campo>
          <Campo rotulo="O que vestir"><Textarea rows={5} value={f.uniforme ?? ""} onChange={(e) => set("uniforme", e.target.value)} placeholder={"Uniforme do colégio\nTênis confortável"} /></Campo>
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium"><Checkbox checked={f.lanche_incluso} onChange={(v) => set("lanche_incluso", v)} /> Alimentação inclusa</label>
            <Textarea rows={5} placeholder={"1 sanduíche\n1 fruta\n1 garrafinha de água"} value={f.lanche_obs ?? ""} onChange={(e) => set("lanche_obs", e.target.value)} />
          </div>
          <Campo rotulo="O que não é permitido"><Textarea rows={5} value={f.nao_permitido ?? ""} onChange={(e) => set("nao_permitido", e.target.value)} placeholder={"Isopor ou caixas térmicas\nCaixas de som"} /></Campo>
          <Campo rotulo="Avisos importantes" className="sm:col-span-2" ajuda="Ex.: chuva, objetos perdidos, guarda-volumes, se haverá aula no dia.">
            <Textarea rows={4} value={f.avisos ?? ""} onChange={(e) => set("avisos", e.target.value)} />
          </Campo>
          <Campo rotulo="Contato para dúvidas"><Input value={f.contato_responsavel ?? ""} onChange={(e) => set("contato_responsavel", e.target.value)} placeholder="Ex.: Coordenação, pela agenda digital ou (11) 3333-4444" /></Campo>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => nav(-1)}>Cancelar</Button>
        <Button type="submit" variant="marca" disabled={salvando}>{id ? "Salvar alterações" : f.gratuito ? (f.sem_custo || !pode.direcao ? "Criar e abrir a adesão" : "Criar e lançar os custos") : pode.direcao ? "Criar e ir para a precificação" : `Criar e enviar para a precificação`}</Button>
      </div>
    </form>
  );
}
