import * as XLSX from "xlsx";

export type Celula = string | number | boolean | null | undefined;
export interface Aba { nome: string; linhas: Celula[][] }

/** Gera um .xlsx com várias abas (primeira linha = cabeçalho). */
export function exportarExcel(nomeArquivo: string, abas: Aba[]) {
  const wb = XLSX.utils.book_new();
  for (const a of abas) {
    const ws = XLSX.utils.aoa_to_sheet(a.linhas);
    ws["!cols"] = (a.linhas[0] ?? []).map((_, i) => ({ wch: Math.min(42, Math.max(9, ...a.linhas.slice(0, 300).map((r) => String(r[i] ?? "").length + 1))) }));
    XLSX.utils.book_append_sheet(wb, ws, a.nome.slice(0, 31));
  }
  XLSX.writeFile(wb, nomeArquivo.endsWith(".xlsx") ? nomeArquivo : `${nomeArquivo}.xlsx`);
}

export function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** Lê CSV, XLS/XLSX ou HTML exportado (SophiA) como matriz de texto. Detecta Windows-1252. */
export async function lerMatriz(arquivo: File): Promise<string[][]> {
  const buf = await arquivo.arrayBuffer();
  const texto = /\.(csv|txt|html?)$/i.test(arquivo.name) || /text\//.test(arquivo.type);
  let wb: XLSX.WorkBook;
  if (texto) {
    let t = new TextDecoder("utf-8").decode(buf);
    if (t.includes(String.fromCharCode(0xfffd))) t = new TextDecoder("windows-1252").decode(buf);
    wb = XLSX.read(t, { type: "string", raw: true });
  } else {
    wb = XLSX.read(buf, { type: "array" });
  }
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false, defval: "" }).map((l) => l.map((c) => String(c ?? "").trim()));
}

/** Texto colado (tab, ponto e vírgula ou vírgula). */
export function lerTexto(txt: string): string[][] {
  const primeira = txt.split(/\r?\n/)[0] || "";
  const sep = ([";", "\t", ","] as const).map((d) => [d, primeira.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const wb = XLSX.read(txt, { type: "string", raw: true, FS: sep } as XLSX.ParsingOptions);
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false, defval: "" }).map((l) => l.map((c) => String(c ?? "").trim()));
}
