// Cupom em comandos ESC/POS para impressoras térmicas Bluetooth (58 mm = 32 colunas, 80 mm = 48 colunas).
// Texto sem acentos: as impressoras baratas variam a tabela de caracteres e trocam "ç/ã" por símbolos.
import { ativos, pagoV, rotuloDesconto, saldoV, situacaoItemRecibo, subV, totV, type VendaC } from "./dominio";
import type { Config } from "./tipos";
import { dataCurta, dataHora, moeda, nVenda, tamRotulo } from "./format";

export const COLUNAS = { "58mm": 32, "80mm": 48 } as const;

const semAcento = (s: string) =>
  String(s ?? "").replace(/[\u00a0\u202f]/g, " ").replace(/º/g, "o").replace(/ª/g, "a").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[–—]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/·/g, "-").replace(/[^\x20-\x7E]/g, "");

type Linha = { t: string; alinhar?: "e" | "c" | "d"; negrito?: boolean; grande?: boolean };

function quebrar(t: string, n: number): string[] {
  const out: string[] = [];
  for (const par of semAcento(t).split("\n")) {
    let atual = "";
    for (const p of par.split(" ")) {
      if (!atual) atual = p;
      else if ((atual + " " + p).length <= n) atual += " " + p;
      else { out.push(atual); atual = p; }
      while (atual.length > n) { out.push(atual.slice(0, n)); atual = atual.slice(n); }
    }
    out.push(atual);
  }
  return out;
}
const duas = (e: string, d: string, n: number) => {
  e = semAcento(e); d = semAcento(d);
  const espaco = n - d.length - 1;
  return (e.length > espaco ? e.slice(0, Math.max(0, espaco)) : e).padEnd(Math.max(0, espaco)) + " " + d;
};

/** Linhas do cupom (também usadas no teste e na pré-visualização). */
export function linhasCupom(v: VendaC, cfg: Config, atendente: string, largura: "58mm" | "80mm"): Linha[] {
  const n = COLUNAS[largura];
  const L: Linha[] = [];
  const add = (t: string, o: Omit<Linha, "t"> = {}) => quebrar(t, o.grande ? Math.floor(n / 2) : n).forEach((x) => L.push({ t: x, ...o }));
  const tracejado = () => L.push({ t: "-".repeat(n) });
  const vias = cfg.cupom_duas_vias ? ["Via do responsavel", "Via da secretaria"] : ["Via do responsavel"];
  vias.forEach((via, i) => {
    if (i > 0) { L.push({ t: "" }); L.push({ t: "- - - corte aqui - - -", alinhar: "c" }); L.push({ t: "" }); }
    add(cfg.escola_nome || "Colegio Nova Meta", { alinhar: "c", negrito: true });
    if (cfg.escola_cnpj) add("CNPJ " + cfg.escola_cnpj, { alinhar: "c" });
    if (cfg.escola_endereco) add(cfg.escola_endereco, { alinhar: "c" });
    if (cfg.escola_telefone) add(cfg.escola_telefone, { alinhar: "c" });
    tracejado();
    add("RECIBO N " + nVenda(v.numero), { alinhar: "c", negrito: true });
    add(`${dataHora(v.data)} - ${via}`, { alinhar: "c" });
    add("Nao e documento fiscal", { alinhar: "c" });
    tracejado();
    add("Aluno: " + v.aluno_nome, { negrito: true });
    if (v.aluno_serie || v.aluno_turma) add("Serie/turma: " + [v.aluno_serie, v.aluno_turma].filter(Boolean).join(" - "));
    if (v.aluno_responsavel) add("Resp.: " + v.aluno_responsavel);
    add(`Pedido por: ${v.canal} - Atend.: ${atendente}`);
    tracejado();
    for (const it of v.itens) {
      add(`${it.nome} - Tam. ${tamRotulo(it.tamanho)}${it.status === "cancelado" ? " (cancelado)" : ""}`, { negrito: true });
      L.push({ t: duas(`${it.qtd} x ${moeda(it.preco_unit)} ${situacaoItemRecibo(it.status)}`, moeda(it.qtd * it.preco_unit), n) });
    }
    tracejado();
    L.push({ t: duas("Subtotal", moeda(subV(v)), n) });
    if (+v.desconto) L.push({ t: duas(rotuloDesconto(v), "- " + moeda(v.desconto), n) });
    L.push({ t: duas("TOTAL", moeda(totV(v)), Math.floor(n / 2)), negrito: true, grande: true });
    L.push({ t: duas("Pago", moeda(pagoV(v)), n) });
    const saldo = saldoV(v);
    L.push({ t: duas("Saldo a pagar", moeda(saldo), n), negrito: saldo > 0 });
    tracejado();
    add(v.cancelada ? "VENDA CANCELADA" : saldo <= 0.005 ? "PAGAMENTO QUITADO" : pagoV(v) > 0 ? "PAGAMENTO PARCIAL" : "PAGAMENTO PENDENTE", { negrito: true });
    for (const p of v.pagamentos) add(`${dataCurta(p.data)} ${p.forma}${p.parcelas > 1 ? " " + p.parcelas + "x" : ""}: ${moeda(p.valor)}`);
    if (ativos(v).some((it) => it.status === "aguardando")) { L.push({ t: "" }); add("Itens sob encomenda: avisaremos pelo WhatsApp quando chegarem para retirada na secretaria."); }
    if (cfg.rodape_recibo) { L.push({ t: "" }); add(cfg.rodape_recibo); }
    L.push({ t: "" }, { t: "" }, { t: "" });
    L.push({ t: "_".repeat(Math.min(n, 30)), alinhar: "c" });
    add(via === "Via da secretaria" ? "Assinatura do responsavel" : "Secretaria", { alinhar: "c" });
  });
  return L;
}

/** Bytes ESC/POS prontos para mandar à impressora. */
export function bytesCupom(v: VendaC, cfg: Config, atendente: string, largura: "58mm" | "80mm"): Uint8Array {
  const out: number[] = [];
  const cmd = (...b: number[]) => out.push(...b);
  cmd(0x1b, 0x40); // inicializa
  cmd(0x1b, 0x74, 0x00); // tabela PC437 (só ASCII é usado)
  for (const l of linhasCupom(v, cfg, atendente, largura)) {
    cmd(0x1b, 0x61, l.alinhar === "c" ? 1 : l.alinhar === "d" ? 2 : 0);
    cmd(0x1b, 0x45, l.negrito ? 1 : 0);
    cmd(0x1d, 0x21, l.grande ? 0x11 : 0x00);
    for (const ch of l.t) out.push(ch.charCodeAt(0) & 0x7f);
    cmd(0x0a);
  }
  cmd(0x1b, 0x61, 0, 0x1b, 0x45, 0, 0x1d, 0x21, 0);
  cmd(0x1b, 0x64, 4); // avança 4 linhas para destacar
  cmd(0x1d, 0x56, 0x42, 0x00); // corte (ignorado por quem não tem guilhotina)
  return new Uint8Array(out);
}

// ============================================================
// Envio: Web Bluetooth (Chrome no Android, Windows, Mac) e RawBT (app Android) como alternativa
// ============================================================
/* eslint-disable @typescript-eslint/no-explicit-any */
const SERVICOS = [
  "000018f0-0000-1000-8000-00805f9b34fb", // impressoras genéricas (MTP, PT-210, GOOJPRT…)
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "0000ae30-0000-1000-8000-00805f9b34fb",
  "0000fee7-0000-1000-8000-00805f9b34fb",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455", // módulos Microchip/ISSC
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
];

let caracteristica: any = null;

export const temBluetooth = () => typeof navigator !== "undefined" && !!(navigator as any).bluetooth;
export const ehAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

async function conectar(): Promise<any> {
  if (caracteristica?.service?.device?.gatt?.connected) return caracteristica;
  const bt = (navigator as any).bluetooth;
  const device = await bt.requestDevice({ acceptAllDevices: true, optionalServices: SERVICOS });
  const gatt = await device.gatt.connect();
  for (const s of await gatt.getPrimaryServices()) {
    for (const c of await s.getCharacteristics()) {
      if (c.properties.write || c.properties.writeWithoutResponse) {
        caracteristica = c;
        return c;
      }
    }
  }
  throw new Error("A impressora conectou, mas não aceitou o envio. Ela pode ser só Bluetooth clássico: use o app RawBT.");
}

/** Envia por Web Bluetooth em pedaços (o BLE aceita poucos bytes por vez). */
export async function imprimirBluetooth(dados: Uint8Array) {
  const c = await conectar();
  const pedaco = 100;
  for (let i = 0; i < dados.length; i += pedaco) {
    const parte = dados.slice(i, i + pedaco);
    if (c.properties.writeWithoutResponse) await c.writeValueWithoutResponse(parte);
    else await c.writeValue(parte);
    await new Promise((r) => setTimeout(r, 20));
  }
}

/** Abre o app RawBT (Android) com o cupom; ele imprime em qualquer impressora Bluetooth pareada. */
export function imprimirRawBT(dados: Uint8Array) {
  let bin = "";
  dados.forEach((b) => (bin += String.fromCharCode(b)));
  window.location.href = "rawbt:base64," + btoa(bin);
}
