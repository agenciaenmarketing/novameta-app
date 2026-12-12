// Gera supabase/seed.sql a partir de src/data/seed.ts (datas relativas a current_date).
// Uso: npm run seed:sql
import { gerarSeed } from "../src/data/seed";

// Datas viram deslocamentos sobre uma base fixa e, no SQL, "current_date + n".
const BASE = Date.UTC(2030, 0, 1);
const dados = gerarSeed({
  dia: (n) => new Date(BASE + n * 86400000).toISOString().slice(0, 10),
  instante: (n, h = 9) => new Date(BASE + n * 86400000 + h * 3600000).toISOString(),
});
const offset = (iso: string) => Math.round((Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) - BASE) / 86400000);

function valor(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (Array.isArray(v) && v.every((x) => typeof x === "string")) return `'{${v.join(",")}}'`;
  if (typeof v === "object") return `'${JSON.stringify(v).replace(/'/g, "''")}'::jsonb`;
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return `(current_date + ${offset(s)})`;
  const m = s.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):00:00\.000Z$/);
  if (m) return `((current_date + ${offset(m[1])})::timestamptz + interval '${Number(m[2])} hours')`;
  return `'${s.replace(/'/g, "''")}'`;
}

function inserts(tabela: string, linhas: Record<string, unknown>[], conflito = "do nothing"): string {
  if (!linhas.length) return "";
  const cols = Object.keys(linhas[0]);
  const vals = linhas.map((l) => `  (${cols.map((c) => valor(l[c])).join(", ")})`).join(",\n");
  const set = conflito === "update"
    ? `(participacao_id) do update set ${cols.filter((c) => c !== "id" && c !== "participacao_id").map((c) => `${c} = excluded.${c}`).join(", ")}`
    : conflito;
  return `insert into public.${tabela} (${cols.join(", ")}) values\n${vals}\non conflict ${set};\n\n`;
}


let sql = `-- GERADO por scripts/gerar-seed.ts — não edite à mão (npm run seed:sql).
-- Dados fictícios: 3 turmas, 60 alunos, 1 passeio em andamento, 1 fechado e 1 curso de férias com planos.
-- Usuários não entram no seed: o primeiro cadastro vira Direção e convida os demais.

`;
sql += inserts("turmas", dados.turmas as any);
sql += inserts("alunos", dados.alunos as any);
sql += inserts("passeios", dados.passeios as any);
sql += inserts("passeio_turmas", dados.passeio_turmas as any);
sql += inserts("planos", dados.planos as any);
sql += inserts("participacoes", dados.participacoes as any);
sql += inserts("cobrancas", dados.cobrancas as any, "update");
sql += inserts("custos_passeio", dados.custos_passeio as any);
sql += inserts("parametros_precificacao", dados.parametros_precificacao as any);
// Comunicados não entram: os textos têm datas por extenso. Gere a régua pela aba Comunicados.
process.stdout.write(sql);
