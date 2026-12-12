import { useCallback, useEffect, useRef, useState } from "react";
import type { Backend } from "./backend";
import { criarSupabaseBackend } from "./supabaseBackend";
import { criarLocalBackend } from "./localBackend";
import { criarApiBackend } from "./apiBackend";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const chave = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

// VITE_BACKEND=api → API PHP + MySQL do novameta.app (produção no Hostinger).
const api = import.meta.env.VITE_BACKEND === "api";
export const db: Backend = api
  ? criarApiBackend((import.meta.env.VITE_API_URL as string | undefined) ?? "/api")
  : url && chave ? criarSupabaseBackend(url, chave) : criarLocalBackend();

// Barramento simples: toda gravação chama mudou() e as telas abertas recarregam.
const ouvintes = new Set<() => void>();
export function mudou() {
  ouvintes.forEach((f) => f());
}

export function useDados<T>(carregar: () => Promise<T>, deps: unknown[] = []) {
  const [dados, setDados] = useState<T | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const ref = useRef(carregar);
  ref.current = carregar;
  const seq = useRef(0);

  const recarregar = useCallback(async () => {
    const meu = ++seq.current;
    try {
      const d = await ref.current();
      if (meu === seq.current) {
        setDados(d);
        setErro(null);
      }
    } catch (e) {
      if (meu === seq.current) setErro((e as Error).message);
    } finally {
      if (meu === seq.current) setCarregando(false);
    }
  }, []);

  useEffect(() => {
    setCarregando(true);
    recarregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    ouvintes.add(recarregar);
    return () => {
      ouvintes.delete(recarregar);
    };
  }, [recarregar]);

  return { dados, carregando, erro, recarregar };
}
