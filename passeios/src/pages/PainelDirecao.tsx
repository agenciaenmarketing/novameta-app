import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { db, useDados } from "@/data";
import type { Segmento, TipoAtividade } from "@/lib/types";
import { useTaxas } from "@/hooks/useTaxas";
import { calcularFechamento } from "@/lib/fechamento";
import { PARAMETROS_PADRAO } from "@/lib/precificacao";
import { data, moeda, pct } from "@/lib/format";
import { SEGMENTOS } from "@/lib/rotulos";
import { exportar } from "@/lib/exportar";
import { Cabecalho, Carregando, Erro, Kpi, Vazio } from "@/components/comum";
import { BadgeStatus } from "@/components/StatusPasseio";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Campo, Input, Select } from "@/components/ui/input";
import { Download } from "lucide-react";

export default function PainelDirecao() {
  const anoAtual = new Date().getFullYear();
  const [ano, setAno] = useState(anoAtual);
  const [segmento, setSegmento] = useState<"" | Segmento>("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [tipo, setTipo] = useState<"" | TipoAtividade>("");
  const taxas = useTaxas();

  const { dados, carregando, erro } = useDados(async () => {
    const [passeios, pts, turmas, parts, cobs, custos, params] = await Promise.all([
      db.select("passeios"), db.select("passeio_turmas"), db.select("turmas"), db.select("participacoes"),
      db.select("cobrancas"), db.select("custos_passeio"), db.select("parametros_precificacao"),
    ]);
    return { passeios, pts, turmas, parts, cobs, custos, params };
  });

  const linhas = useMemo(() => {
    if (!dados) return [];
    const segTurma = new Map(dados.turmas.map((t) => [t.id, t.segmento]));
    return dados.passeios
      .filter((p) => Number(p.data.slice(0, 4)) === ano && (!de || p.data >= de) && (!ate || p.data <= ate))
      .filter((p) => !tipo || (p.tipo ?? "passeio") === tipo)
      .filter((p) => !segmento || dados.pts.some((pt) => pt.passeio_id === p.id && segTurma.get(pt.turma_id) === segmento))
      .sort((a, b) => a.data.localeCompare(b.data))
      .map((p) => {
        const parts = dados.parts.filter((x) => x.passeio_id === p.id);
        const cobs = dados.cobs.filter((x) => x.passeio_id === p.id);
        const custos = dados.custos.filter((x) => x.passeio_id === p.id);
        const params = dados.params.find((x) => x.passeio_id === p.id) ?? { passeio_id: p.id, ...PARAMETROS_PADRAO };
        const f = calcularFechamento(p, parts, cobs, custos, params, parts.length, undefined, taxas);
        const sim = parts.filter((x) => x.resposta === "sim").length;
        const segs = [...new Set(dados.pts.filter((pt) => pt.passeio_id === p.id).map((pt) => segTurma.get(pt.turma_id)).filter(Boolean))] as Segmento[];
        // Antes do fechamento o lucro é parcial: receita recebida até agora menos custos (realizados ou previstos).
        return { p, adesao: parts.length ? (sim / parts.length) * 100 : 0, sim, total: parts.length, recebido: f.receitaBruta, lucro: f.lucro, margem: f.margem, segs };
      });
  }, [dados, ano, segmento, de, ate, tipo, taxas]);

  if (carregando) return <Carregando />;
  if (erro) return <Erro msg={erro} />;

  const validos = linhas.filter((l) => l.p.status !== "cancelado");
  const totRecebido = validos.reduce((s, l) => s + l.recebido, 0);
  const totLucro = validos.reduce((s, l) => s + l.lucro, 0);
  const totAlunos = validos.reduce((s, l) => s + l.sim, 0);
  const adesaoMedia = validos.length ? validos.reduce((s, l) => s + l.adesao, 0) / validos.length : 0;
  const anos = [...new Set((dados?.passeios ?? []).map((p) => Number(p.data.slice(0, 4))).concat(anoAtual))].sort((a, b) => b - a);

  return (
    <>
      <Cabecalho
        titulo="Painel da Direção"
        descricao="Todos os passeios e eventos do ano: adesão, recebido, lucro e margem."
        acoes={<Button variant="outline" onClick={() => exportar(`painel_${ano}`, linhas.map((l) => ({ Nome: l.p.nome, Tipo: l.p.tipo === "evento" ? "Evento" : "Passeio", Data: data(l.p.data), Status: l.p.status, Segmentos: l.segs.map((s) => SEGMENTOS[s]).join(", "), "Adesão %": Math.round(l.adesao), Confirmados: l.sim, Recebido: l.recebido, Lucro: Math.round(l.lucro * 100) / 100, "Margem %": Math.round(l.margem * 10) / 10 })))}><Download /> Exportar</Button>}
      />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Campo rotulo="Ano"><Select value={ano} onChange={(e) => setAno(Number(e.target.value))}>{anos.map((a) => <option key={a} value={a}>{a}</option>)}</Select></Campo>
        <Campo rotulo="Tipo">
          <Select value={tipo} onChange={(e) => setTipo(e.target.value as "" | TipoAtividade)}>
            <option value="">Passeios e eventos</option>
            <option value="passeio">Só passeios</option>
            <option value="evento">Só eventos</option>
          </Select>
        </Campo>
        <Campo rotulo="Segmento">
          <Select value={segmento} onChange={(e) => setSegmento(e.target.value as Segmento | "")}>
            <option value="">Todos</option>
            {Object.entries(SEGMENTOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </Campo>
        <Campo rotulo="De"><Input type="date" value={de} onChange={(e) => setDe(e.target.value)} /></Campo>
        <Campo rotulo="Até"><Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></Campo>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-5">
        <Kpi rotulo="Passeios/eventos" valor={validos.length} detalhe={`${linhas.length - validos.length} cancelado(s)`} />
        <Kpi rotulo="Alunos confirmados" valor={totAlunos} />
        <Kpi rotulo="Adesão média" valor={pct(adesaoMedia, 0)} />
        <Kpi rotulo="Recebido no ano" valor={moeda(totRecebido)} destaque="verde" />
        <Kpi rotulo="Lucro no ano" valor={moeda(totLucro)} detalhe={totRecebido ? `margem ${pct((totLucro / totRecebido) * 100)}` : undefined} destaque={totLucro >= 0 ? "verde" : "vermelho"} />
      </div>
      {!linhas.length ? <Vazio titulo="Nenhum passeio ou evento no período" /> : (
        <Card className="overflow-x-auto">
          <table className="tabela">
            <thead><tr><th>Passeio/evento</th><th>Data</th><th>Status</th><th className="hidden md:table-cell">Segmentos</th><th className="text-right">Adesão</th><th className="text-right">Recebido</th><th className="text-right">Lucro</th><th className="text-right">Margem</th></tr></thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.p.id}>
                  <td><Link to={`/passeios/${l.p.id}`} className="font-medium hover:underline">{l.p.tipo === "evento" ? "🎉 " : "🚌 "}{l.p.nome}</Link></td>
                  <td>{data(l.p.data)}</td>
                  <td><BadgeStatus status={l.p.status} /></td>
                  <td className="hidden text-xs md:table-cell">{l.segs.map((s) => SEGMENTOS[s]).join(", ")}</td>
                  <td className="text-right">{pct(l.adesao, 0)}</td>
                  <td className="text-right">{moeda(l.recebido)}</td>
                  <td className={`text-right font-medium ${l.lucro < 0 ? "text-erro" : ""}`}>{moeda(l.lucro)}</td>
                  <td className="text-right">{pct(l.margem)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="p-3 text-xs text-muted-foreground">Para os ainda não fechados, lucro e margem são parciais (recebido até agora − custos realizados ou previstos).</p>
        </Card>
      )}
    </>
  );
}
