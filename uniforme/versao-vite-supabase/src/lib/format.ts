import { DIAS, MESES_L } from "./constantes";

const fmtMoeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const fmtInt = new Intl.NumberFormat("pt-BR");

export const r2 = (n: number) => Math.round((+n || 0) * 100) / 100;
export const moeda = (v: number | null | undefined) => (v == null || Number.isNaN(v) ? "—" : fmtMoeda.format(v));
export const num = (v: number) => fmtInt.format(Math.round(+v || 0));
export const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) + "%" : "—");
export function moedaK(n: number) {
  n = +n || 0;
  if (Math.abs(n) >= 1000) return "R$ " + (n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil";
  return "R$ " + Math.round(n);
}
export const fDias = (d: number | null | undefined) =>
  d == null ? "—" : (Math.round(d * 10) / 10).toLocaleString("pt-BR") + (Math.abs(d) === 1 ? " dia" : " dias");

/** "1.234,56" | "1234.56" | "R$ 10" → number (vazio = 0) */
export function parseNum(s: unknown): number {
  if (typeof s === "number") return s;
  let t = String(s ?? "").trim().replace(/\s|R\$/g, "");
  if (!t) return 0;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const v = parseFloat(t);
  return Number.isFinite(v) ? v : 0;
}
export const fmtIn = (n: number | null | undefined | string) => (n === null || n === undefined || n === "" ? "" : String(n).replace(".", ","));

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/** Data local yyyy-mm-dd de um ISO/Date (yyyy-mm-dd passa direto, sem fuso). */
export function dayKey(x: string | Date | null | undefined): string {
  if (!x) return "";
  if (typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x)) return x;
  const d = new Date(x);
  if (isNaN(+d)) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const hoje = () => dayKey(new Date());
export const agoraISO = () => new Date().toISOString();
export function parseDay(k: string) {
  const [y, m, d] = dayKey(k).split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function addDias(k: string, n: number) {
  const d = parseDay(k);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}
export function diffDias(a: string | null | undefined, b: string | null | undefined): number {
  if (!a || !b) return 0;
  return Math.round((+parseDay(b) - +parseDay(a)) / 864e5);
}
export function data(x: string | null | undefined) {
  const k = dayKey(x);
  if (!k) return "—";
  const [y, m, d] = k.split("-");
  return `${d}/${m}/${y}`;
}
export function dataCurta(x: string | null | undefined) {
  const k = dayKey(x);
  if (!k) return "—";
  const [, m, d] = k.split("-");
  return `${d}/${m}`;
}
export function hora(x: string | null | undefined) {
  const d = new Date(x ?? "");
  return isNaN(+d) ? "" : pad(d.getHours()) + ":" + pad(d.getMinutes());
}
export const dataHora = (x: string | null | undefined) => `${data(x)} ${hora(x)}`.trim();
export function dataLonga(k: string) {
  const d = parseDay(k);
  return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES_L[d.getMonth()]} de ${d.getFullYear()}`;
}
export const nVenda = (n: number | null | undefined) => (n ? String(n).padStart(5, "0") : "—");
export const nPedido = (n: number | null | undefined) => (n ? "PF-" + String(n).padStart(4, "0") : "PF-novo");
export const tamRotulo = (t: string) => (t === "UN" ? "Único" : t);
export const primeiroNome = (s: string | null | undefined) => (s || "").trim().split(/\s+/)[0] || "";
export { pad };
