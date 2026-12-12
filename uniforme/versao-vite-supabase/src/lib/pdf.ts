// Recibo (A4, duas vias) e etiqueta de reserva (100×62 mm) em PDF.
import { jsPDF } from "jspdf";
import { LOGO_PDF } from "@/assets/logoPdf";
import { ativos, pagoV, rotuloDesconto, saldoV, situacaoItemRecibo, subV, totV, type VendaC } from "./dominio";
import type { Config } from "./tipos";
import { data, dataCurta, dataHora, hoje, moeda, nVenda, tamRotulo } from "./format";
import { baixar } from "./exportar";

const pdfT = (s: unknown) => String(s ?? "").replace(/[–—]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, "...").replace(/[^\x00-\xFF]/g, "");

export function reciboPDF(v: VendaC, cfg: Config, atendente: string) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const T = (t: unknown, x: number, y: number, o?: Parameters<jsPDF["text"]>[3]) => doc.text(pdfT(t), x, y, o);
  const desenhar = (y0: number, via: string) => {
    let y = y0;
    doc.addImage(LOGO_PDF, "PNG", 14, y, 11 * (496 / 549), 11);
    doc.setFont("helvetica", "bold"); doc.setFontSize(13); T(cfg.escola_nome || "Colégio Nova Meta", 27, y + 5);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(90);
    const l1 = [cfg.escola_cnpj ? "CNPJ " + cfg.escola_cnpj : "", cfg.escola_telefone, cfg.escola_email].filter(Boolean).join("  ·  ");
    if (l1) T(l1, 27, y + 9.5);
    if (cfg.escola_endereco) T(cfg.escola_endereco, 27, y + 13);
    doc.setTextColor(0); doc.setFont("helvetica", "bold"); doc.setFontSize(12); T("RECIBO Nº " + nVenda(v.numero), 196, y + 5, { align: "right" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); T(dataHora(v.data), 196, y + 10, { align: "right" });
    doc.setTextColor(110); T(via, 196, y + 14, { align: "right" }); doc.setTextColor(0);
    y += 17;
    doc.setDrawColor(255, 242, 0); doc.setLineWidth(1); doc.line(14, y, 196, y); y += 6;
    doc.setFontSize(9);
    const kv = (k: string, val: string, x: number, yy: number) => { doc.setTextColor(100); T(k, x, yy); doc.setTextColor(0); T(val || "—", x + 24, yy); };
    kv("Aluno", v.aluno_nome, 14, y); kv("Série/Turma", [v.aluno_serie, v.aluno_turma].filter(Boolean).join(" / "), 110, y); y += 5;
    kv("Responsável", v.aluno_responsavel, 14, y); kv("Telefone", v.aluno_telefone, 110, y); y += 5;
    kv("Pedido por", v.canal, 14, y); kv("Atendimento", atendente, 110, y); y += 7;
    doc.setFillColor(240, 238, 230); doc.rect(14, y - 4, 182, 6, "F"); doc.setFont("helvetica", "bold"); doc.setFontSize(8);
    T("PRODUTO", 16, y); T("TAM.", 104, y); T("QTD", 128, y, { align: "right" }); T("UNIT.", 148, y, { align: "right" }); T("TOTAL", 170, y, { align: "right" }); T("SITUAÇÃO", 173, y);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.8); y += 5.5;
    for (const it of v.itens) {
      if (it.status === "cancelado") doc.setTextColor(150);
      T(doc.splitTextToSize(pdfT(it.nome), 84)[0], 16, y); T(tamRotulo(it.tamanho), 104, y); T(String(it.qtd), 128, y, { align: "right" });
      T(moeda(it.preco_unit), 148, y, { align: "right" }); T(moeda(it.qtd * it.preco_unit), 170, y, { align: "right" });
      T(situacaoItemRecibo(it.status), 173, y);
      doc.setTextColor(0); doc.setDrawColor(215); doc.setLineWidth(0.2); doc.line(14, y + 1.8, 196, y + 1.8); y += 5.2;
    }
    y += 3;
    const tot = totV(v), pago = pagoV(v), saldo = saldoV(v);
    let yr = y;
    const tl = (k: string, val: string, neg?: boolean) => { doc.setFont("helvetica", neg ? "bold" : "normal"); T(k, 148, yr, { align: "right" }); T(val, 170, yr, { align: "right" }); yr += 4.6; };
    doc.setFontSize(9); tl("Subtotal", moeda(subV(v))); if (+v.desconto) tl(rotuloDesconto(v), "- " + moeda(v.desconto));
    doc.setFontSize(10.5); tl("TOTAL", moeda(tot), true); doc.setFontSize(9); tl("Pago", moeda(pago)); tl("Saldo a pagar", moeda(saldo), saldo > 0);
    let yl = y;
    doc.setFontSize(9); doc.setFont("helvetica", "bold");
    T(v.cancelada ? "VENDA CANCELADA" : saldo <= 0.005 ? "PAGAMENTO QUITADO" : pago > 0 ? "PAGAMENTO PARCIAL" : "PAGAMENTO PENDENTE", 14, yl); yl += 4.6;
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
    for (const p of v.pagamentos.slice(0, 4)) { T(`${dataCurta(p.data)}  ${p.forma}${p.parcelas > 1 ? " " + p.parcelas + "x" : ""}: ${moeda(p.valor)}`, 14, yl); yl += 4.2; }
    y = Math.max(yr, yl) + 2;
    if (ativos(v).some((i) => i.status === "aguardando")) { doc.setFontSize(8); T("Itens sob encomenda: avisaremos pelo WhatsApp quando chegarem para retirada na secretaria.", 14, y); y += 4.2; }
    if (cfg.rodape_recibo) { doc.setFontSize(8); doc.splitTextToSize(pdfT(cfg.rodape_recibo), 180).slice(0, 2).forEach((l: string) => { T(l, 14, y); y += 4; }); }
    y += 6; doc.setDrawColor(0); doc.setLineWidth(0.2); doc.line(14, y, 90, y); doc.line(120, y, 196, y); doc.setFontSize(7.5); doc.setTextColor(90);
    T("Assinatura do responsável", 14, y + 3.5); T("Secretaria", 120, y + 3.5); doc.setTextColor(0);
  };
  if (v.itens.length <= 6) {
    desenhar(10, "Via do responsável");
    doc.setLineDashPattern([1.5, 1.5], 0); doc.setDrawColor(150); doc.line(8, 148.5, 202, 148.5); doc.setLineDashPattern([], 0);
    doc.setFontSize(7); doc.setTextColor(150); T("corte aqui", 105, 147.3, { align: "center" }); doc.setTextColor(0);
    desenhar(156, "Via da secretaria");
  } else {
    desenhar(10, "Via do responsável");
    doc.addPage();
    desenhar(10, "Via da secretaria");
  }
  baixar(doc.output("blob"), `recibo-${nVenda(v.numero)}.pdf`);
}

export function etiquetaPDF(v: VendaC, itens: VendaC["itens"], cfg: Config) {
  const doc = new jsPDF({ unit: "mm", format: [100, 62], orientation: "landscape" });
  const T = (t: unknown, x: number, y: number, o?: Parameters<jsPDF["text"]>[3]) => doc.text(pdfT(t), x, y, o);
  const saldo = saldoV(v);
  itens.forEach((it, i) => {
    if (i) doc.addPage([100, 62], "landscape");
    doc.setLineWidth(0.5); doc.rect(3, 3, 94, 56); doc.setLineDashPattern([1, 1], 0); doc.rect(5, 5, 90, 52); doc.setLineDashPattern([], 0);
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); T((cfg.escola_nome || "").toUpperCase() + " - RESERVA", 8, 11);
    doc.setFontSize(14); T(doc.splitTextToSize(pdfT(v.aluno_nome), 84)[0], 8, 20);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); T([v.aluno_serie, v.aluno_turma].filter(Boolean).join(" · ") || "—", 8, 26);
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); T(doc.splitTextToSize(pdfT(it.nome), 66)[0], 8, 35);
    doc.setFontSize(22); T(tamRotulo(it.tamanho), 92, 38, { align: "right" });
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); T(`Qtd: ${it.qtd}   ·   Pedido nº ${nVenda(v.numero)}`, 8, 42);
    T(`Chegou em ${data(it.separado_em || hoje())}`, 8, 47.5);
    doc.setFont("helvetica", "bold"); T(saldo > 0 ? `COBRAR NA RETIRADA: ${moeda(saldo)}` : "PAGO", 8, 54);
  });
  baixar(doc.output("blob"), `etiqueta-${nVenda(v.numero)}.pdf`);
}

/** Cupom em PDF para impressora térmica (80 mm ou 58 mm de largura, altura conforme o conteúdo). */
export function cupomPDF(v: VendaC, cfg: Config, atendente: string, largura: "80mm" | "58mm") {
  const L = largura === "80mm" ? 80 : 58;
  const M = largura === "80mm" ? 4 : 2.5;
  const W = L - 2 * M;
  const fs = largura === "80mm" ? 8.5 : 7.2;
  const lh = fs * 0.42;
  const vias = cfg.cupom_duas_vias ? ["Via do responsável", "Via da secretaria"] : ["Via do responsável"];

  const desenhar = (doc: jsPDF) => {
    const T = (t: unknown, x: number, y: number, o?: Parameters<jsPDF["text"]>[3]) => doc.text(pdfT(t), x, y, o);
    let y = M + 2;
    const centro = (t: string, tam = fs, negrito = false) => {
      doc.setFont("helvetica", negrito ? "bold" : "normal"); doc.setFontSize(tam);
      for (const l of doc.splitTextToSize(pdfT(t), W)) { T(l, L / 2, y, { align: "center" }); y += tam * 0.42; }
    };
    const texto = (t: string, negrito = false) => {
      doc.setFont("helvetica", negrito ? "bold" : "normal"); doc.setFontSize(fs);
      for (const l of doc.splitTextToSize(pdfT(t), W)) { T(l, M, y); y += lh; }
    };
    const par = (k: string, val: string, negrito = false, tam = fs) => {
      doc.setFont("helvetica", negrito ? "bold" : "normal"); doc.setFontSize(tam);
      T(k, M, y); T(val, L - M, y, { align: "right" }); y += tam * 0.45;
    };
    const tracejado = () => { y += 0.6; doc.setLineDashPattern([1, 1], 0); doc.setDrawColor(0); doc.setLineWidth(0.2); doc.line(M, y, L - M, y); doc.setLineDashPattern([], 0); y += lh + 0.4; };

    vias.forEach((via, vi) => {
      if (vi > 0) { y += 3; centro("- - - - corte aqui - - - -", fs - 1.5); y += 3; }
      const t = 10;
      doc.addImage(LOGO_PDF, "PNG", L / 2 - (t * (496 / 549)) / 2, y - 1, t * (496 / 549), t);
      y += t + 1.5;
      centro(cfg.escola_nome || "Colégio Nova Meta", fs + 1.5, true);
      if (cfg.escola_cnpj) centro("CNPJ " + cfg.escola_cnpj, fs - 0.5);
      if (cfg.escola_endereco) centro(cfg.escola_endereco, fs - 0.5);
      if (cfg.escola_telefone) centro(cfg.escola_telefone, fs - 0.5);
      tracejado();
      centro("RECIBO Nº " + nVenda(v.numero), fs + 1.5, true);
      centro(`${dataHora(v.data)} · ${via}`, fs - 0.5);
      centro("Não é documento fiscal", fs - 1.5);
      tracejado();
      texto("Aluno: " + v.aluno_nome, true);
      if (v.aluno_serie || v.aluno_turma) texto("Série/turma: " + [v.aluno_serie, v.aluno_turma].filter(Boolean).join(" · "));
      if (v.aluno_responsavel) texto("Resp.: " + v.aluno_responsavel);
      texto(`Pedido por: ${v.canal} · Atend.: ${atendente}`);
      tracejado();
      for (const i of v.itens) {
        texto(`${i.nome} · Tam. ${tamRotulo(i.tamanho)}${i.status === "cancelado" ? " (cancelado)" : ""}`, true);
        par(`${i.qtd} x ${moeda(i.preco_unit)} · ${situacaoItemRecibo(i.status)}`, moeda(i.qtd * i.preco_unit));
        y += 0.6;
      }
      tracejado();
      par("Subtotal", moeda(subV(v)));
      if (+v.desconto) par(rotuloDesconto(v), "- " + moeda(v.desconto));
      y += 0.6; par("TOTAL", moeda(totV(v)), true, fs + 2.5); y += 0.4;
      par("Pago", moeda(pagoV(v)));
      const saldo = saldoV(v);
      par("Saldo a pagar", moeda(saldo), saldo > 0);
      tracejado();
      texto(v.cancelada ? "VENDA CANCELADA" : saldo <= 0.005 ? "PAGAMENTO QUITADO" : pagoV(v) > 0 ? "PAGAMENTO PARCIAL" : "PAGAMENTO PENDENTE", true);
      for (const p of v.pagamentos) texto(`${dataCurta(p.data)} ${p.forma}${p.parcelas > 1 ? " " + p.parcelas + "x" : ""}: ${moeda(p.valor)}`);
      if (ativos(v).some((i) => i.status === "aguardando")) { y += 1; texto("Itens sob encomenda: avisaremos pelo WhatsApp quando chegarem para retirada na secretaria."); }
      if (cfg.rodape_recibo) { y += 1; texto(cfg.rodape_recibo); }
      y += 9; doc.setLineWidth(0.2); doc.line(M + 4, y, L - M - 4, y); y += lh;
      centro(via === "Via da secretaria" ? "Assinatura do responsável" : "Secretaria", fs - 1);
      y += 3;
    });
    return y;
  };

  // 1ª passada mede a altura; 2ª desenha no tamanho exato da bobina
  const altura = desenhar(new jsPDF({ unit: "mm", format: [L, 2000] })) + 2;
  const doc = new jsPDF({ unit: "mm", format: [L, Math.max(altura, 60)] });
  desenhar(doc);
  baixar(doc.output("blob"), `recibo-${nVenda(v.numero)}-${largura}.pdf`);
}
