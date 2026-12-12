import { useMemo, useState } from "react";
import { Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { db, mudou, useB } from "@/data";
import { traduzirErro } from "@/lib/acoes";
import { ativos, pagInfo, porNome, resumoItens, saldoV, situacaoVenda, soma, totV } from "@/lib/dominio";
import { lerMatriz, lerTexto } from "@/lib/exportar";
import { CAMPOS_ALUNO, linhaParaGravar, mapearColunas, planejarImportacao, type Mapa } from "@/lib/importacao";
import { data, moeda, num, nVenda } from "@/lib/format";
import type { Aluno } from "@/lib/tipos";
import { normalizar } from "@/lib/utils";
import { CamposAluno, salvarAluno, seriesDe, type AlunoForm } from "@/components/Alunos";
import { Aviso, Busca, Cabecalho, Kpi, Selo, TabelaCard, Tam, Vazio } from "@/components/comum";
import { Button } from "@/components/ui/button";
import { Campo, Checkbox, Input, Select, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function Alunos() {
  const { base } = useB();
  const [q, setQ] = useState("");
  const [serie, setSerie] = useState("");
  const [ficha, setFicha] = useState<AlunoForm | null>(null);
  const [imp, setImp] = useState(false);
  const [lim, setLim] = useState(150);
  const [inat, setInat] = useState(false);
  const stats = useMemo(() => {
    const s = new Map<string, { n: number; tot: number; saldo: number; ult: string }>();
    for (const v of base.vendas) {
      if (!v.aluno_id || v.cancelada) continue;
      let o = s.get(v.aluno_id);
      if (!o) s.set(v.aluno_id, (o = { n: 0, tot: 0, saldo: 0, ult: "" }));
      o.n++; o.tot += totV(v); o.saldo += saldoV(v);
      if (v.data > o.ult) o.ult = v.data;
    }
    return s;
  }, [base.vendas]);
  const series = [...new Set(base.alunos.map((a) => a.serie).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
  const nq = normalizar(q);
  const lista = base.alunos
    .filter((a) => (inat || a.ativo !== false) && (!serie || a.serie === serie) && (!nq || normalizar(a.nome).includes(nq) || normalizar(a.responsavel).includes(nq) || (a.matricula ?? "") === q.trim()))
    .sort(porNome);

  return (
    <>
      <Cabecalho
        titulo="Alunos"
        descricao="Base usada nas vendas. Cada aluno guarda o histórico de compras e os tamanhos que já levou."
        acoes={<><Button variant="outline" onClick={() => setImp(true)}><Upload /> Importar planilha</Button><Button variant="marca" onClick={() => setFicha({ nome: "" })}><Plus /> Novo aluno</Button></>}
      />
      {imp && <ImportarDialog onFechar={() => setImp(false)} />}
      {ficha && <FichaAluno key={ficha.id ?? "novo"} a={ficha} onFechar={() => setFicha(null)} />}
      {!base.alunos.length ? (
        <Vazio titulo="A base de alunos está vazia" descricao="Importe a planilha de alunos do SophiA (CSV ou Excel) para ter o histórico de compras por aluno." acao={<Button onClick={() => setImp(true)}><Upload /> Importar planilha</Button>} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Busca valor={q} onChange={setQ} placeholder="Buscar aluno, responsável ou matrícula" />
            <Select className="w-44" value={serie} onChange={(e) => setSerie(e.target.value)}><option value="">Todas as séries</option>{series.map((s) => <option key={s}>{s}</option>)}</Select>
            <label className="flex items-center gap-2 text-sm"><Checkbox checked={inat} onChange={setInat} /> Incluir inativos</label>
          </div>
          <p className="my-3 text-sm text-muted-foreground">{num(lista.length)} aluno(s)</p>
          <TabelaCard>
            <table className="tabela">
              <thead><tr><th>Aluno</th><th>Série / turma</th><th>Responsável</th><th className="n">Compras</th><th className="n">Total</th><th className="n">Em aberto</th><th>Última compra</th></tr></thead>
              <tbody>
                {lista.slice(0, lim).map((a) => {
                  const s = stats.get(a.id);
                  return (
                    <tr key={a.id} className={a.ativo === false ? "clicavel apagada" : "clicavel"} tabIndex={0} onClick={() => setFicha(a)} onKeyDown={(e) => e.key === "Enter" && setFicha(a)}>
                      <td><b>{a.nome}</b>{a.matricula && <span className="sub">Matr. {a.matricula}</span>}</td>
                      <td>{[a.serie, a.turma].filter(Boolean).join(" · ") || "—"}</td>
                      <td>{a.responsavel || "—"}<span className="sub">{a.telefone}</span></td>
                      <td className="n">{s?.n ?? 0}</td><td className="n">{s ? moeda(s.tot) : "—"}</td>
                      <td className={s && s.saldo > 0 ? "n font-semibold text-erro" : "n"}>{s && s.saldo > 0 ? moeda(s.saldo) : "—"}</td>
                      <td>{s?.ult ? data(s.ult) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TabelaCard>
          {lista.length > lim && <div className="mt-3 text-center"><Button variant="outline" onClick={() => setLim((l) => l + 300)}>Mostrar mais</Button></div>}
        </>
      )}
    </>
  );
}

function FichaAluno({ a, onFechar }: { a: AlunoForm; onFechar: () => void }) {
  const { base } = useB();
  const [f, setF] = useState<AlunoForm>({ ...a });
  const [ocupado, setOcupado] = useState(false);
  const vs = a.id ? base.vendas.filter((v) => v.aluno_id === a.id).sort((x, y) => y.data.localeCompare(x.data)) : [];
  const validas = vs.filter((v) => !v.cancelada);
  const tams = new Map<string, { t: string; d: string }>();
  for (const v of [...validas].reverse()) for (const i of ativos(v)) tams.set(i.nome, { t: i.tamanho, d: v.data });
  const emAberto = soma(vs, (v) => saldoV(v));
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader><DialogTitle>{a.id ? a.nome : "Novo aluno"}</DialogTitle></DialogHeader>
        <div className="grid gap-5 lg:grid-cols-2">
          <CamposAluno f={f} set={setF} series={seriesDe(base.alunos)} />
          {a.id && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <Kpi rotulo="Compras" valor={validas.length} />
                <Kpi rotulo="Total" valor={moeda(soma(validas, (v) => totV(v)))} />
                <Kpi rotulo="Em aberto" valor={moeda(emAberto)} tom={emAberto > 0 ? "down" : ""} />
              </div>
              {tams.size > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Últimos tamanhos comprados</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1.5">{[...tams].map(([n, x]) => <span key={n} className="flex items-center gap-1.5 text-sm">{n} <Tam t={x.t} /></span>)}</div>
                </div>
              )}
            </div>
          )}
        </div>
        {a.id && (
          <div className="space-y-2">
            <b className="text-sm">Histórico de compras</b>
            {!vs.length ? <p className="text-sm text-muted-foreground">Nenhuma compra registrada.</p> : (
              <TabelaCard>
                <table className="tabela">
                  <thead><tr><th>Nº</th><th>Data</th><th>Itens</th><th className="n">Total</th><th>Pagamento</th><th>Situação</th></tr></thead>
                  <tbody>
                    {vs.map((v) => (
                      <tr key={v.id} className={v.cancelada ? "apagada" : ""}>
                        <td className="numtag">{nVenda(v.numero)}</td><td>{data(v.data)}</td><td className="text-xs">{resumoItens(v, 4)}</td>
                        <td className="n">{moeda(totV(v))}</td><td><Selo e={pagInfo(v)} /></td><td><Selo e={situacaoVenda(v)} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TabelaCard>
            )}
          </div>
        )}
        <DialogFooter className="items-center">
          {a.id && <label className="mr-auto flex items-center gap-2 text-sm"><Checkbox checked={f.ativo !== false} onChange={(c) => setF({ ...f, ativo: c })} /> Aluno ativo</label>}
          <Button variant="outline" onClick={onFechar}>Fechar</Button>
          <Button disabled={ocupado} onClick={async () => { setOcupado(true); const r = await salvarAluno(f); setOcupado(false); if (r) onFechar(); }}>Salvar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ImportarDialog({ onFechar }: { onFechar: () => void }) {
  const { base } = useB();
  const [linhas, setLinhas] = useState<string[][] | null>(null);
  const [mapa, setMapa] = useState<Mapa | null>(null);
  const [txt, setTxt] = useState("");
  const [erro, setErro] = useState("");
  const [prog, setProg] = useState<{ feito: number; total: number; erros: number } | null>(null);

  function carregar(m: string[][]) {
    const limpo = m.filter((l) => l.some((c) => c !== ""));
    const i = limpo.findIndex((l) => l.filter((c) => c !== "").length >= 2);
    if (i < 0 || limpo.length - i < 2) return setErro("Não encontrei linhas suficientes. A primeira linha deve ter os nomes das colunas.");
    setErro("");
    setLinhas(limpo.slice(i));
    setMapa(mapearColunas(limpo[i]));
  }
  async function arquivo(file?: File) {
    if (!file) return;
    try { carregar(await lerMatriz(file)); } catch { setErro("Não consegui ler o arquivo. Salve como CSV ou XLSX e tente de novo."); }
  }
  const plano = useMemo(() => (linhas && mapa ? planejarImportacao(linhas.slice(1), mapa, base.alunos) : []), [linhas, mapa, base.alunos]);
  const novos = plano.filter((p) => !p.existente).length;

  async function importar() {
    const total = plano.length;
    setProg({ feito: 0, total, erros: 0 });
    let feito = 0, erros = 0;
    const novosL = plano.filter((p) => !p.existente).map(linhaParaGravar);
    for (let i = 0; i < novosL.length; i += 300) {
      const lote = novosL.slice(i, i + 300);
      try { await db.insert("alunos", lote); feito += lote.length; } catch (e) {
        // lote com problema: tenta um a um para salvar o que der
        for (const l of lote) { try { await db.insert("alunos", [l]); feito++; } catch { erros++; console.warn(traduzirErro(e)); } }
      }
      setProg({ feito, total, erros });
    }
    const fila = plano.filter((p) => p.existente).map(linhaParaGravar);
    const trabalhador = async () => {
      while (fila.length) {
        const { id, ...resto } = fila.shift()! as Partial<Aluno> & { id: string };
        try { await db.update("alunos", { id }, resto); feito++; } catch { erros++; }
        setProg({ feito, total, erros });
      }
    };
    await Promise.all([trabalhador(), trabalhador(), trabalhador()]);
    await mudou();
    if (erros) toast.warning(`${feito} aluno(s) importado(s) · ${erros} com erro`);
    else toast.success(`${feito} aluno(s) importado(s)`);
  }

  const concluido = prog && prog.feito + prog.erros >= prog.total;
  return (
    <Dialog open onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>Importar base de alunos</DialogTitle>
          <DialogDescription>Planilha exportada do SophiA (ou outro sistema) em CSV ou Excel. Quem já está na base é atualizado, sem duplicar.</DialogDescription>
        </DialogHeader>
        {!linhas || !mapa ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">A primeira linha precisa ter os títulos das colunas, por exemplo: Nome, Série, Turma, Matrícula, Responsável, Telefone, E-mail.</p>
            <Campo rotulo="Arquivo"><Input type="file" accept=".csv,.txt,.xlsx,.xls,.html,.htm" onChange={(e) => arquivo(e.target.files?.[0])} /></Campo>
            <Campo rotulo="Ou cole aqui as linhas da planilha"><Textarea rows={6} placeholder={"Nome;Série;Turma;Responsável;Telefone\nAna Souza;3º ano;A;Maria Souza;21999990000"} value={txt} onChange={(e) => setTxt(e.target.value)} /></Campo>
            <Button variant="outline" disabled={!txt.trim()} onClick={() => carregar(lerTexto(txt))}>Ler texto colado</Button>
            {erro && <Aviso tom="vermelho">{erro}</Aviso>}
          </div>
        ) : prog ? (
          <div className="space-y-3">
            <b>{concluido ? "Importação concluída" : "Importando…"} {prog.feito} de {prog.total}</b>
            <Progress value={((prog.feito + prog.erros) / Math.max(1, prog.total)) * 100} />
            {prog.erros > 0 && <p className="text-sm text-erro">{prog.erros} linha(s) não foram salvas (ex.: matrícula repetida). Tente importar de novo; as já salvas serão atualizadas, sem duplicar.</p>}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">{linhas.length - 1} linha(s) lidas. Confira qual coluna corresponde a cada campo:</p>
            <div className="grid gap-3 sm:grid-cols-4">
              {CAMPOS_ALUNO.map((c) => (
                <Campo key={c.k} rotulo={c.rotulo}>
                  <Select value={mapa[c.k]} onChange={(e) => setMapa({ ...mapa, [c.k]: +e.target.value })}>
                    <option value={-1}>— não importar —</option>
                    {linhas[0].map((h, i) => <option key={i} value={i}>{h || `Coluna ${i + 1}`}</option>)}
                  </Select>
                </Campo>
              ))}
            </div>
            {mapa.nome < 0 && <Aviso tom="vermelho">Escolha a coluna do nome do aluno.</Aviso>}
            <p className="text-sm"><b>{novos}</b> novo(s) · <b>{plano.length - novos}</b> já cadastrado(s) serão atualizados (mesma matrícula, ou mesmo nome e série).</p>
            <TabelaCard>
              <table className="tabela">
                <thead><tr>{CAMPOS_ALUNO.map((c) => <th key={c.k}>{c.rotulo}</th>)}<th /></tr></thead>
                <tbody>{plano.slice(0, 6).map((p, i) => <tr key={i}>{CAMPOS_ALUNO.map((c) => <td key={c.k} className="text-xs">{p.dados[c.k]}</td>)}<td className="text-xs text-muted-foreground">{p.existente ? "atualiza" : "novo"}</td></tr>)}</tbody>
              </table>
            </TabelaCard>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>{concluido ? "Concluir" : "Cancelar"}</Button>
          {linhas && mapa && !prog && <Button disabled={!plano.length || mapa.nome < 0} onClick={importar}>Importar {plano.length} aluno(s)</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
