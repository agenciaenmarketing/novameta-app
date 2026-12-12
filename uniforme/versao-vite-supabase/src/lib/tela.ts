import { useSyncExternalStore } from "react";

// Computador = tela larga com mouse. Celular e tablet (toque) usam só a Nova venda.
const CONSULTA = "(min-width: 1024px) and (hover: hover) and (pointer: fine)";

function assinar(cb: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => undefined;
  const m = window.matchMedia(CONSULTA);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
}
const ler = () => (typeof window === "undefined" || !window.matchMedia ? true : window.matchMedia(CONSULTA).matches);

export function useComputador() {
  return useSyncExternalStore(assinar, ler, () => true);
}
