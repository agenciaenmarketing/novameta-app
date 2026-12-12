import { describe, expect, it } from "vitest";
import { bytesCupom, COLUNAS, linhasCupom } from "./escpos";
import { CONFIG_PADRAO, montarBase } from "./dominio";
import { gerarDemo } from "@/data/seed";

describe("cupom ESC/POS (impressora Bluetooth)", () => {
  const b = montarBase(gerarDemo("2026-10-09"));
  const v = b.vendas.find((x) => x.itens.length >= 3) ?? b.vendas[0];
  const cfg = { ...CONFIG_PADRAO, escola_cnpj: "12.345.678/0001-90", rodape_recibo: "Trocas em até 30 dias com a etiqueta e o recibo." };
  for (const largura of ["58mm", "80mm"] as const) {
    it(`nenhuma linha passa de ${COLUNAS[largura]} colunas em ${largura}`, () => {
      for (const l of linhasCupom(v, cfg, "Paula Secretaria", largura)) {
        expect(l.t.length).toBeLessThanOrEqual(l.grande ? COLUNAS[largura] / 2 : COLUNAS[largura]);
      }
    });
  }
  it("gera só bytes ASCII com inicialização e corte", () => {
    const d = bytesCupom(v, cfg, "Paula Secretaria", "58mm");
    expect([...d.slice(0, 2)]).toEqual([0x1b, 0x40]);
    expect([...d.slice(-4)]).toEqual([0x1d, 0x56, 0x42, 0x00]);
    expect([...d].every((x) => x < 0x80)).toBe(true);
  });
});
