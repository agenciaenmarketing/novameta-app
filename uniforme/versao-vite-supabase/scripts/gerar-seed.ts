// Gera supabase/seed.sql com o catálogo inicial (fornecedores, produtos e preços por grade).
import { catalogoSeed, FORNECEDORES_SEED } from "../src/data/seed";

const q = (v: unknown) => (v === null || v === undefined ? "null" : typeof v === "number" || typeof v === "boolean" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const { produtos, produto_precos } = catalogoSeed();
const out: string[] = ["-- Catálogo inicial do Sistema de Uniformes (gerado por scripts/gerar-seed.ts). Pode rodar mais de uma vez.", "begin;"];
for (const f of FORNECEDORES_SEED)
  out.push(`insert into public.fornecedores (id, nome, contato, email, telefone, prazo_medio_dias, obs, ativo) values (${[f.id, f.nome, f.contato, f.email, f.telefone, f.prazo_medio_dias, f.obs, f.ativo].map(q).join(", ")}) on conflict do nothing;`);
for (const p of produtos)
  out.push(`insert into public.produtos (id, nome, categoria, fornecedor_id, estoque_minimo, ativo) values (${[p.id, p.nome, p.categoria, p.fornecedor_id, p.estoque_minimo, p.ativo].map(q).join(", ")}) on conflict do nothing;`);
for (const p of produto_precos)
  out.push(`insert into public.produto_precos (id, produto_id, grade, preco_venda) values (${[p.id, p.produto_id, p.grade, p.preco_venda].map(q).join(", ")}) on conflict do nothing;`);
out.push("commit;");
console.log(out.join("\n"));
