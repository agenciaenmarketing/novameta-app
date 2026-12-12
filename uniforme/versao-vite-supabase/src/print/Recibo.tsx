import { ativos, pagoV, rotuloDesconto, saldoV, situacaoItemRecibo, subV, totV, type VendaC } from "@/lib/dominio";
import type { Config } from "@/lib/tipos";
import { data, dataCurta, dataHora, hoje, moeda, nVenda, tamRotulo } from "@/lib/format";

const LOGO = `${import.meta.env.BASE_URL}logo.png`;

function Via({ v, cfg, atendente, via }: { v: VendaC; cfg: Config; atendente: string; via: string }) {
  const tot = totV(v), pago = pagoV(v), saldo = saldoV(v);
  const situ = v.cancelada ? "Venda cancelada" : saldo <= 0.005 ? "Pagamento quitado" : pago > 0 ? "Pagamento parcial" : "Pagamento pendente";
  return (
    <div style={{ padding: "9mm 12mm", fontSize: "9.5pt", color: "#111", fontFamily: "Poppins, Arial, sans-serif" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "3px solid #fff200", paddingBottom: "3mm" }}>
        <div style={{ display: "flex", gap: "3mm", alignItems: "center" }}>
          <img src={LOGO} alt="" style={{ height: "13mm" }} />
          <div>
            <div style={{ fontWeight: 700, fontSize: "12.5pt" }}>{cfg.escola_nome}</div>
            <div style={{ color: "#555", fontSize: "8pt" }}>{[cfg.escola_cnpj && "CNPJ " + cfg.escola_cnpj, cfg.escola_telefone, cfg.escola_email].filter(Boolean).join(" · ")}</div>
            {cfg.escola_endereco && <div style={{ color: "#555", fontSize: "8pt" }}>{cfg.escola_endereco}</div>}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontWeight: 700, fontSize: "12pt" }}>Recibo nº {nVenda(v.numero)}</div>
          <div style={{ fontSize: "8.5pt" }}>{dataHora(v.data)}</div>
          <div style={{ fontSize: "8pt", color: "#777" }}>{via}</div>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1mm 6mm", margin: "3mm 0" }}>
        <div><span style={{ color: "#666" }}>Aluno:</span> <b>{v.aluno_nome}</b></div>
        <div><span style={{ color: "#666" }}>Série/turma:</span> {[v.aluno_serie, v.aluno_turma].filter(Boolean).join(" · ") || "—"}</div>
        <div><span style={{ color: "#666" }}>Responsável:</span> {v.aluno_responsavel || "—"}</div>
        <div><span style={{ color: "#666" }}>Telefone:</span> {v.aluno_telefone || "—"}</div>
        <div><span style={{ color: "#666" }}>Pedido por:</span> {v.canal}</div>
        <div><span style={{ color: "#666" }}>Atendimento:</span> {atendente}</div>
      </div>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "8.8pt" }}>
        <thead>
          <tr style={{ background: "#f0eee6" }}>
            {["Produto", "Tam.", "Qtd", "Unit.", "Total", "Situação"].map((h, i) => (
              <th key={h} style={{ textAlign: i >= 2 && i <= 4 ? "right" : "left", padding: "1mm 1.5mm", fontSize: "7.5pt", textTransform: "uppercase" }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {v.itens.map((i) => (
            <tr key={i.id} style={{ borderBottom: "1px solid #ddd", color: i.status === "cancelado" ? "#999" : undefined }}>
              <td style={{ padding: "1mm 1.5mm" }}>{i.nome}</td>
              <td style={{ padding: "1mm 1.5mm" }}>{tamRotulo(i.tamanho)}</td>
              <td style={{ padding: "1mm 1.5mm", textAlign: "right" }}>{i.qtd}</td>
              <td style={{ padding: "1mm 1.5mm", textAlign: "right" }}>{moeda(i.preco_unit)}</td>
              <td style={{ padding: "1mm 1.5mm", textAlign: "right" }}>{moeda(i.qtd * i.preco_unit)}</td>
              <td style={{ padding: "1mm 1.5mm" }}>{situacaoItemRecibo(i.status)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: "2.5mm", gap: "6mm" }}>
        <div style={{ fontSize: "8.5pt" }}>
          <b style={{ textTransform: "uppercase" }}>{situ}</b>
          {v.pagamentos.slice(0, 4).map((p) => (
            <div key={p.id}>{dataCurta(p.data)} {p.forma}{p.parcelas > 1 ? ` ${p.parcelas}x` : ""}: {moeda(p.valor)}</div>
          ))}
        </div>
        <table style={{ fontSize: "9pt" }}>
          <tbody>
            <tr><td style={{ paddingRight: "4mm" }}>Subtotal</td><td style={{ textAlign: "right" }}>{moeda(subV(v))}</td></tr>
            {+v.desconto > 0 && <tr><td>{rotuloDesconto(v)}</td><td style={{ textAlign: "right" }}>- {moeda(v.desconto)}</td></tr>}
            <tr style={{ fontWeight: 700, fontSize: "10.5pt" }}><td>Total</td><td style={{ textAlign: "right" }}>{moeda(tot)}</td></tr>
            <tr><td>Pago</td><td style={{ textAlign: "right" }}>{moeda(pago)}</td></tr>
            <tr style={{ fontWeight: saldo > 0 ? 700 : 400 }}><td>Saldo a pagar</td><td style={{ textAlign: "right" }}>{moeda(saldo)}</td></tr>
          </tbody>
        </table>
      </div>
      {ativos(v).some((i) => i.status === "aguardando") && (
        <div style={{ fontSize: "8pt", marginTop: "2mm" }}>Itens sob encomenda: avisaremos pelo WhatsApp quando chegarem para retirada na secretaria.</div>
      )}
      {cfg.rodape_recibo && <div style={{ fontSize: "8pt", marginTop: "1mm" }}>{cfg.rodape_recibo}</div>}
      <div style={{ display: "flex", gap: "20mm", marginTop: "9mm", fontSize: "7.5pt", color: "#666" }}>
        <div style={{ flex: 1, borderTop: "1px solid #000", paddingTop: "1mm" }}>Assinatura do responsável</div>
        <div style={{ flex: 1, borderTop: "1px solid #000", paddingTop: "1mm" }}>Secretaria</div>
      </div>
    </div>
  );
}

/** A4 com duas vias e linha de corte; com mais de 6 itens, uma via por página. */
export function ReciboImpresso({ v, cfg, atendente }: { v: VendaC; cfg: Config; atendente: string }) {
  const umaPorPagina = v.itens.length > 6;
  return (
    <div style={{ width: "210mm", background: "#fff" }}>
      <div style={{ height: umaPorPagina ? "297mm" : "148.5mm", overflow: "hidden", pageBreakAfter: umaPorPagina ? "always" : undefined }}>
        <Via v={v} cfg={cfg} atendente={atendente} via="Via do responsável" />
      </div>
      {!umaPorPagina && (
        <div style={{ borderTop: "1px dashed #999", position: "relative" }}>
          <span style={{ position: "absolute", top: "-2.2mm", left: "50%", transform: "translateX(-50%)", background: "#fff", padding: "0 2mm", fontSize: "7pt", color: "#999" }}>corte aqui</span>
        </div>
      )}
      <div style={{ height: umaPorPagina ? "297mm" : "148mm", overflow: "hidden" }}>
        <Via v={v} cfg={cfg} atendente={atendente} via="Via da secretaria" />
      </div>
    </div>
  );
}

/** Etiqueta de reserva 100×62 mm (uma por item). */
export function EtiquetasImpressas({ v, itens, cfg }: { v: VendaC; itens: VendaC["itens"]; cfg: Config }) {
  const saldo = saldoV(v);
  return (
    <>
      {itens.map((it, i) => (
        <div key={it.id} style={{ width: "100mm", height: "62mm", boxSizing: "border-box", padding: "3mm", pageBreakAfter: i < itens.length - 1 ? "always" : undefined, fontFamily: "Poppins, Arial, sans-serif", color: "#000" }}>
          <div style={{ border: "1.5px solid #000", height: "100%", boxSizing: "border-box", padding: "2.5mm 3.5mm", display: "flex", flexDirection: "column", gap: "1mm" }}>
            <div style={{ fontWeight: 700, fontSize: "8pt", textTransform: "uppercase" }}>{cfg.escola_nome} — reserva</div>
            <div style={{ fontWeight: 700, fontSize: "13pt", lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{v.aluno_nome}</div>
            <div style={{ fontSize: "9pt" }}>{[v.aluno_serie, v.aluno_turma].filter(Boolean).join(" · ") || "—"}</div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1mm" }}>
              <b style={{ fontSize: "10.5pt" }}>{it.nome}</b>
              <b style={{ fontSize: "20pt" }}>{tamRotulo(it.tamanho)}</b>
            </div>
            <div style={{ fontSize: "8.5pt" }}>Qtd: {it.qtd} · Pedido nº {nVenda(v.numero)} · chegou em {data(it.separado_em || hoje())}</div>
            <div style={{ marginTop: "auto", fontWeight: 700, fontSize: "10pt" }}>{saldo > 0 ? `COBRAR NA RETIRADA: ${moeda(saldo)}` : "PAGO"}</div>
          </div>
        </div>
      ))}
    </>
  );
}

/** Cupom para impressora térmica (maquininha de cartão / bobina 80 mm ou 58 mm). Só preto, sem fundos. */
export function ReciboCupom({ v, cfg, atendente, largura }: { v: VendaC; cfg: Config; atendente: string; largura: "80mm" | "58mm" }) {
  const vias = cfg.cupom_duas_vias ? ["Via do responsável", "Via da secretaria"] : ["Via do responsável"];
  return (
    <div style={{ width: largura, background: "#fff" }}>
      {vias.map((via, i) => (
        <div key={via}>
          {i > 0 && <div style={{ textAlign: "center", fontSize: "7pt", margin: "3mm 0", letterSpacing: "1px" }}>- - - - - - corte aqui - - - - - -</div>}
          <ViaCupom v={v} cfg={cfg} atendente={atendente} largura={largura} via={via} />
        </div>
      ))}
    </div>
  );
}

function ViaCupom({ v, cfg, atendente, largura, via }: { v: VendaC; cfg: Config; atendente: string; largura: "80mm" | "58mm"; via: string }) {
  const estreito = largura === "58mm";
  const fs = estreito ? 7.6 : 8.8;
  const tot = totV(v), pago = pagoV(v), saldo = saldoV(v);
  const situ = v.cancelada ? "VENDA CANCELADA" : saldo <= 0.005 ? "PAGAMENTO QUITADO" : pago > 0 ? "PAGAMENTO PARCIAL" : "PAGAMENTO PENDENTE";
  const linha = <div style={{ borderTop: "1px dashed #000", margin: "1.6mm 0" }} />;
  const par = (k: string, val: string, forte?: boolean, grande?: boolean) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: "2mm", fontWeight: forte ? 700 : 400, fontSize: grande ? `${fs + 2.5}pt` : undefined }}>
      <span>{k}</span><span style={{ whiteSpace: "nowrap" }}>{val}</span>
    </div>
  );
  return (
    <div style={{ padding: estreito ? "2mm 2mm" : "3mm 4mm", fontFamily: "Arial, Helvetica, sans-serif", fontSize: `${fs}pt`, lineHeight: 1.3, color: "#000" }}>
      <div style={{ textAlign: "center" }}>
        <img src={LOGO} alt="" style={{ height: estreito ? "9mm" : "11mm", filter: "grayscale(1) contrast(1.4)" }} />
        <div style={{ fontWeight: 700, fontSize: `${fs + 1.5}pt` }}>{cfg.escola_nome}</div>
        {cfg.escola_cnpj && <div>CNPJ {cfg.escola_cnpj}</div>}
        {cfg.escola_endereco && <div>{cfg.escola_endereco}</div>}
        {cfg.escola_telefone && <div>{cfg.escola_telefone}</div>}
      </div>
      {linha}
      <div style={{ textAlign: "center" }}>
        <div style={{ fontWeight: 700, fontSize: `${fs + 1.5}pt` }}>RECIBO Nº {nVenda(v.numero)}</div>
        <div>{dataHora(v.data)} · {via}</div>
        <div style={{ fontSize: `${fs - 1}pt` }}>Não é documento fiscal</div>
      </div>
      {linha}
      <div><b>Aluno:</b> {v.aluno_nome}</div>
      {(v.aluno_serie || v.aluno_turma) && <div><b>Série/turma:</b> {[v.aluno_serie, v.aluno_turma].filter(Boolean).join(" · ")}</div>}
      {v.aluno_responsavel && <div><b>Resp.:</b> {v.aluno_responsavel}</div>}
      <div><b>Pedido por:</b> {v.canal} · <b>Atend.:</b> {atendente}</div>
      {linha}
      {v.itens.map((i) => (
        <div key={i.id} style={{ marginBottom: "1.2mm", textDecoration: i.status === "cancelado" ? "line-through" : undefined }}>
          <div style={{ fontWeight: 700 }}>{i.nome} · Tam. {tamRotulo(i.tamanho)}</div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>{i.qtd} x {moeda(i.preco_unit)} · {situacaoItemRecibo(i.status)}</span>
            <span style={{ whiteSpace: "nowrap" }}>{moeda(i.qtd * i.preco_unit)}</span>
          </div>
        </div>
      ))}
      {linha}
      {par("Subtotal", moeda(subV(v)))}
      {+v.desconto > 0 && par(rotuloDesconto(v), "- " + moeda(v.desconto))}
      {par("TOTAL", moeda(tot), true, true)}
      {par("Pago", moeda(pago))}
      {par("Saldo a pagar", moeda(saldo), saldo > 0)}
      {linha}
      <div style={{ fontWeight: 700 }}>{situ}</div>
      {v.pagamentos.map((p) => (
        <div key={p.id}>{dataCurta(p.data)} {p.forma}{p.parcelas > 1 ? ` ${p.parcelas}x` : ""}: {moeda(p.valor)}</div>
      ))}
      {ativos(v).some((i) => i.status === "aguardando") && <div style={{ marginTop: "1.5mm" }}>Itens sob encomenda: avisaremos pelo WhatsApp quando chegarem para retirada na secretaria.</div>}
      {cfg.rodape_recibo && <div style={{ marginTop: "1.5mm" }}>{cfg.rodape_recibo}</div>}
      <div style={{ borderTop: "1px solid #000", marginTop: "9mm", paddingTop: "0.8mm", textAlign: "center", fontSize: `${fs - 1}pt` }}>
        {via === "Via da secretaria" ? "Assinatura do responsável" : "Secretaria"}
      </div>
      <div style={{ height: "6mm" }} />
    </div>
  );
}
