import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Backend } from "./backend";
import { criarSupabaseBackend } from "./supabaseBackend";
import { criarLocalBackend } from "./localBackend";
import { calcularTudo, montarBase, type Base, type Calc } from "@/lib/dominio";
import type { NomeTabela } from "@/lib/tipos";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

export const db: Backend = url && chave ? criarSupabaseBackend(url, chave) : criarLocalBackend();

// ============================================================
// Base compartilhada: todas as telas leem do mesmo estado e recarregam juntas após qualquer gravação.
// ============================================================
const TABELAS: NomeTabela[] = [
  "config", "profiles", "alunos", "fornecedores", "produtos", "produto_precos", "produto_custos", "vendas", "venda_itens", "venda_pagamentos",
  "pedidos_fornecedor", "pedido_fornecedor_itens", "entregas_fornecedor", "entrega_fornecedor_itens",
  "ajustes_estoque", "ajuste_estoque_itens", "lancamentos_financeiros",
];

interface Estado { base: Base | null; carregando: boolean; erro: string | null; versao: number }
let estado: Estado = { base: null, carregando: false, erro: null, versao: 0 };
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());
let emCurso: Promise<void> | null = null;
let deNovo = false;

async function carregar() {
  const linhas = await Promise.all(TABELAS.map((t) => db.select(t).catch((e) => {
    // financeiro sem permissão volta vazio pela RLS; outras falhas sobem
    if (t === "lancamentos_financeiros") return [];
    throw e;
  })));
  return montarBase(Object.fromEntries(TABELAS.map((t, i) => [t, linhas[i]])));
}

/** Recarrega a base (chamadas simultâneas se juntam numa só). */
export function recarregarBase(): Promise<void> {
  if (emCurso) {
    deNovo = true;
    return emCurso;
  }
  estado = { ...estado, carregando: true };
  avisar();
  emCurso = (async () => {
    try {
      do {
        deNovo = false;
        const base = await carregar();
        estado = { base, carregando: false, erro: null, versao: estado.versao + 1 };
      } while (deNovo);
    } catch (e) {
      estado = { ...estado, carregando: false, erro: (e as Error).message };
    } finally {
      emCurso = null;
      avisar();
    }
  })();
  return emCurso;
}

/** Toda gravação chama mudou(): a base recarrega e as telas abertas atualizam. */
export function mudou() {
  return recarregarBase();
}
export function limparBase() {
  estado = { base: null, carregando: false, erro: null, versao: estado.versao + 1 };
  avisar();
}

function assinar(f: () => void) {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

export function useBase(): { base: Base | null; calc: Calc | null; carregando: boolean; erro: string | null; versao: number } {
  const e = useSyncExternalStore(assinar, () => estado);
  useEffect(() => {
    if (!estado.base && !emCurso && !estado.erro) recarregarBase();
  }, []);
  const calc = useMemo(() => (e.base ? calcularTudo(e.base) : null), [e.base]);
  return { base: e.base, calc, carregando: e.carregando, erro: e.erro, versao: e.versao };
}

// Atualiza quando a janela volta ao foco e a cada 2 minutos (outros atendentes podem ter vendido).
if (typeof window !== "undefined" && db.modo === "supabase") {
  window.addEventListener("focus", () => estado.base && recarregarBase());
  setInterval(() => estado.base && document.visibilityState === "visible" && recarregarBase(), 120000);
}

/** Carregamento avulso (ex.: eventos de uma venda). */
export function useDados<T>(carregarFn: () => Promise<T>, deps: unknown[] = []) {
  const [dados, setDados] = useState<T | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const ref = useRef(carregarFn);
  ref.current = carregarFn;
  const versao = useSyncExternalStore(assinar, () => estado.versao);
  const recarregar = useCallback(async () => {
    try {
      setDados(await ref.current());
      setErro(null);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setCarregando(false);
    }
  }, []);
  useEffect(() => {
    setCarregando(true);
    recarregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, versao]);
  return { dados, carregando, erro, recarregar };
}

/** Base e cálculos já carregados (o AppShell só mostra as telas depois do primeiro carregamento). */
export function useB() {
  const r = useBase();
  return { base: r.base!, calc: r.calc!, versao: r.versao, carregando: r.carregando };
}
