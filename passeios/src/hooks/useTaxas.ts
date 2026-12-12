import { db, useDados } from "@/data";
import { TAXAS_PADRAO } from "@/lib/precificacao";
import type { TaxasPagamento } from "@/lib/types";

/** Taxas por forma de pagamento definidas em Configurações. */
export function useTaxas(): TaxasPagamento {
  const q = useDados(async () => (await db.select("configuracoes", { chave: "taxas_pagamento" }))[0]?.valor as Partial<TaxasPagamento> | undefined);
  return { ...TAXAS_PADRAO, ...(q.dados ?? {}) };
}
