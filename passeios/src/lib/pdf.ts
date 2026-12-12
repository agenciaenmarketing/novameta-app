import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import type { Passeio } from "./types";
import { data, hora } from "./format";
import { LOGO_PDF as LOGO } from "@/assets/logoPdf";

const GRAFITE: [number, number, number] = [36, 32, 33]; // #242021
const AMARELO: [number, number, number] = [255, 242, 0]; // #fff200

function escudo(doc: jsPDF, x: number, y: number, t = 14) {
  // Logo oficial (PNG com fundo transparente), proporção 496×549.
  doc.addImage(LOGO, "PNG", x, y, t * (496 / 549), t);
}

export function cabecalhoPdf(doc: jsPDF, titulo: string, subtitulo: string[]) {
  const w = doc.internal.pageSize.getWidth();
  escudo(doc, 14, 10, 16);
  doc.setTextColor(...GRAFITE);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("Colégio Nova Meta", 34, 16);
  doc.setFontSize(11);
  doc.text(titulo, 34, 22);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  subtitulo.forEach((s, i) => doc.text(s, 34, 27 + i * 4.5));
  doc.setDrawColor(...AMARELO);
  doc.setLineWidth(1.2);
  const y = 29 + subtitulo.length * 4.5;
  doc.line(14, y, w - 14, y);
  return y + 4;
}

function rodape(doc: jsPDF) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(120);
    const w = doc.internal.pageSize.getWidth();
    const h = doc.internal.pageSize.getHeight();
    doc.text(`Gerado em ${new Date().toLocaleString("pt-BR")}`, 14, h - 8);
    doc.text(`Página ${i} de ${n}`, w - 14, h - 8, { align: "right" });
  }
}

export interface LinhaLista {
  aluno: string;
  turma?: string;
  observacoes: string | null;
}

/** Lista de sala A4: nº, aluno, presença ida, presença volta, observações. */
export function pdfListaSala(passeio: Passeio, turma: string, professor: string | null, linhas: LinhaLista[], filtro: string) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const y = cabecalhoPdf(doc, `Lista de sala — ${passeio.nome}`, [
    `Data: ${data(passeio.data)}  ·  Saída ${hora(passeio.hora_saida)}  ·  Retorno ${hora(passeio.hora_retorno)}`,
    `Série: ${turma}${professor ? `  ·  Professor(a): ${professor}` : ""}  ·  ${filtro}  ·  ${linhas.length} aluno(s)`,
  ]);
  tabelaLista(doc, y, linhas);
  rodape(doc);
  doc.save(`lista_${turma}_${passeio.nome}.pdf`.replace(/\s+/g, "_"));
}

/** Embarque geral: uma página por série, com os confirmados daquela série. */
export function pdfEmbarque(passeio: Passeio, linhas: LinhaLista[], filtro: string) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const porTurma = new Map<string, LinhaLista[]>();
  for (const l of linhas) {
    const t = l.turma || "Sem série";
    porTurma.set(t, [...(porTurma.get(t) ?? []), l]);
  }
  const turmas = [...porTurma.keys()].sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }));
  turmas.forEach((t, i) => {
    if (i > 0) doc.addPage();
    const lista = porTurma.get(t)!.sort((a, b) => a.aluno.localeCompare(b.aluno, "pt-BR"));
    const y = cabecalhoPdf(doc, `Embarque — ${passeio.nome}`, [
      `Data: ${data(passeio.data)}  ·  Saída ${hora(passeio.hora_saida)} em ${passeio.local_embarque ?? "—"}  ·  Retorno ${hora(passeio.hora_retorno)}`,
      `Série: ${t}  ·  ${filtro}  ·  ${lista.length} aluno(s)  ·  total: ${linhas.length}`,
    ]);
    tabelaLista(doc, y, lista);
  });
  rodape(doc);
  doc.save(`embarque_${passeio.nome}.pdf`.replace(/\s+/g, "_"));
}

function tabelaLista(doc: jsPDF, y: number, linhas: LinhaLista[]) {
  autoTable(doc, {
    startY: y,
    head: [["Nº", "Aluno", "Ida", "Volta", "Observações"]],
    body: linhas.map((l, i) => [String(i + 1), l.aluno, "", "", l.observacoes ?? ""]),
    theme: "grid",
    styles: { fontSize: 10, cellPadding: 2, lineColor: [200, 200, 200] },
    headStyles: { fillColor: GRAFITE, textColor: AMARELO },
    columnStyles: { 0: { cellWidth: 10, halign: "center" }, 2: { cellWidth: 14 }, 3: { cellWidth: 14 }, 4: { cellWidth: 55 } },
  });
}

export function pdfTexto(titulo: string, subtitulo: string[], texto: string, arquivo: string) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = cabecalhoPdf(doc, titulo, subtitulo) + 4;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.setTextColor(...GRAFITE);
  const w = doc.internal.pageSize.getWidth() - 28;
  const h = doc.internal.pageSize.getHeight();
  // jsPDF/Helvetica não renderiza emoji: remove para não sair lixo.
  const limpo = texto.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "").replace(/\*/g, "");
  for (const linha of doc.splitTextToSize(limpo, w) as string[]) {
    if (y > h - 20) { doc.addPage(); y = 20; }
    doc.text(linha, 14, y);
    y += 5.5;
  }
  rodape(doc);
  doc.save(arquivo);
}

export interface SecaoTabela {
  titulo: string;
  head: string[];
  body: (string | number)[][];
}

/** Caixas de indicadores (rótulo + valor), 4 por linha. */
function kpisPdf(doc: jsPDF, y: number, kpis: [string, string][]) {
  const w = doc.internal.pageSize.getWidth();
  const cols = 4, gap = 3, larg = (w - 28 - gap * (cols - 1)) / cols, alt = 15;
  kpis.forEach(([rotulo, valor], i) => {
    const x = 14 + (i % cols) * (larg + gap);
    const yy = y + Math.floor(i / cols) * (alt + gap);
    doc.setFillColor(i < cols ? 255 : 245, i < cols ? 250 : 245, i < cols ? 200 : 245);
    doc.setDrawColor(220);
    doc.setLineWidth(0.2);
    doc.roundedRect(x, yy, larg, alt, 1.5, 1.5, "FD");
    doc.setTextColor(110);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text(rotulo.toUpperCase(), x + 2.5, yy + 5);
    doc.setTextColor(...GRAFITE);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(valor, x + 2.5, yy + 11.5);
  });
  return y + Math.ceil(kpis.length / cols) * (alt + gap) + 2;
}

export function pdfRelatorio(titulo: string, subtitulo: string[], secoes: SecaoTabela[], textoFinal: { titulo: string; texto: string } | null, arquivo: string, kpis: [string, string][] = []) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = cabecalhoPdf(doc, titulo, subtitulo);
  if (kpis.length) y = kpisPdf(doc, y, kpis);
  for (const s of secoes) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...GRAFITE);
    if (y > doc.internal.pageSize.getHeight() - 40) { doc.addPage(); y = 20; }
    doc.text(s.titulo, 14, y + 4);
    autoTable(doc, {
      startY: y + 6,
      head: [s.head],
      body: s.body.map((r) => r.map(String)),
      theme: "striped",
      styles: { fontSize: 9, cellPadding: 1.6 },
      headStyles: { fillColor: GRAFITE, textColor: AMARELO },
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }
  if (textoFinal) {
    if (y > doc.internal.pageSize.getHeight() - 40) { doc.addPage(); y = 20; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(textoFinal.titulo, 14, y + 4);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    const linhas = doc.splitTextToSize(textoFinal.texto || "—", doc.internal.pageSize.getWidth() - 28) as string[];
    let yy = y + 10;
    for (const l of linhas) {
      if (yy > doc.internal.pageSize.getHeight() - 16) { doc.addPage(); yy = 20; }
      doc.text(l, 14, yy);
      yy += 4.5;
    }
  }
  rodape(doc);
  doc.save(arquivo);
}
