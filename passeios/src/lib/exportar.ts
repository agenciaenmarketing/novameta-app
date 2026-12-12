import * as XLSX from "xlsx";

export type Linha = Record<string, string | number | boolean | null | undefined>;

/** Exporta linhas para XLSX ou CSV (UTF-8 com BOM, separador ";", abre certo no Excel BR). */
export function exportar(nomeArquivo: string, linhas: Linha[], formato: "xlsx" | "csv" = "xlsx", aba = "Dados") {
  const ws = XLSX.utils.json_to_sheet(linhas);
  if (formato === "csv") {
    const csv = XLSX.utils.sheet_to_csv(ws, { FS: ";" });
    baixar(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }), `${nomeArquivo}.csv`);
    return;
  }
  const larguras = Object.keys(linhas[0] ?? {}).map((k) => ({ wch: Math.min(50, Math.max(k.length, ...linhas.map((l) => String(l[k] ?? "").length)) + 2) }));
  ws["!cols"] = larguras;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, aba.slice(0, 31));
  XLSX.writeFile(wb, `${nomeArquivo}.xlsx`);
}

export function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Lê CSV, XLS/XLSX ou HTML exportado (SophiA "dbgGrid") como matriz de texto. */
export async function lerMatriz(arquivo: File): Promise<string[][]> {
  const buf = await arquivo.arrayBuffer();
  const texto = /\.(csv|txt|html?)$/i.test(arquivo.name) || /text\//.test(arquivo.type);
  let wb: XLSX.WorkBook;
  if (texto) {
    let t = new TextDecoder("utf-8").decode(buf);
    // Exportações do SophiA vêm em Windows-1252: acentos viram caractere inválido em UTF-8.
    if (t.includes(String.fromCharCode(0xfffd))) t = new TextDecoder("windows-1252").decode(buf);
    wb = XLSX.read(t, { type: "string", raw: true });
  } else {
    wb = XLSX.read(buf, { type: "array" });
  }
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false, defval: "" }).map((l) => l.map((c) => String(c ?? "").trim()));
}

/** Cabeçalho = primeira linha com 2+ colunas preenchidas; ignora linhas vazias e títulos. */
export async function lerPlanilha(arquivo: File): Promise<{ cabecalho: string[]; linhas: string[][] }> {
  const m = (await lerMatriz(arquivo)).filter((l) => l.some((c) => c !== ""));
  const i = m.findIndex((l) => l.filter((c) => c !== "").length >= 2);
  if (i < 0) return { cabecalho: [], linhas: [] };
  return { cabecalho: m[i], linhas: m.slice(i + 1) };
}

export function nomeArquivo(...partes: string[]) {
  return partes.join("_").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "_").replace(/_+/g, "_").toLowerCase();
}
