import { describe, expect, it } from "vitest";
import { lerRecebidos } from "./baixas";

describe("lerRecebidos", () => {
  it("aceita cabeçalho com sublinhado (relatório do banco) e usa a coluna de turma", () => {
    const m = [
      ["ID_ORDEM", "DATA_RECEBIMENTO", "TOTAL_PREVISTO", "VALOR_PAGAMENTO", "SACADO", "TURMA", "DATA_VCTO", "FORMA_PAGTO"],
      ["1", "23/10/2026", "79", "80,58", "Ana Souza", "3º Ano A", "10/11/2026", "Pix/Transferência"],
    ];
    const l = lerRecebidos(m)!;
    expect(l.linhas[0]).toMatchObject({ nome: "Ana Souza", turma: "3º Ano A", situacao: "pago", dataPagamento: "2026-10-23", valorPago: 80.58, valor: 79, vencimento: "2026-11-10", forma: "pix" });
  });
});
