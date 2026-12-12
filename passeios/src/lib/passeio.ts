import type { Papel, Passeio, StatusPasseio } from "./types";
import { FLUXO_PASSEIO } from "./rotulos";

export function indiceStatus(s: StatusPasseio): number {
  return FLUXO_PASSEIO.indexOf(s);
}

/** Etapas do fluxo; evento gratuito não passa por "Em cobrança". */
export function fluxo(gratuito?: boolean): StatusPasseio[] {
  return gratuito ? FLUXO_PASSEIO.filter((s) => s !== "em_cobranca") : FLUXO_PASSEIO;
}

export function proximoStatus(s: StatusPasseio, gratuito?: boolean): StatusPasseio | null {
  const f = fluxo(gratuito);
  const i = f.indexOf(s);
  if (i < 0 || i >= f.length - 1) return null;
  return f[i + 1];
}

export function somenteLeitura(p: Pick<Passeio, "status">): boolean {
  return p.status === "fechado" || p.status === "cancelado";
}

/**
 * Quem pode levar o passeio de um status para outro.
 * Precificação → Aberto exige valor final (Direção grava ao escolher o preço).
 * Fechar e reabrir: só Direção.
 */
export function podeTransicionar(p: Pick<Passeio, "status" | "valor_final">, para: StatusPasseio, papeis: Papel[]): { ok: boolean; motivo?: string } {
  const dir = papeis.includes("direcao");
  const coord = papeis.includes("coordenacao");
  const fin = papeis.includes("financeiro");
  if (p.status === "fechado") return dir ? { ok: true } : { ok: false, motivo: "Só a Direção reabre o que foi fechado." };
  if (para === "fechado") return dir ? { ok: true } : { ok: false, motivo: "Só a Direção fecha." };
  if (para === "cancelado") return dir ? { ok: true } : { ok: false, motivo: "Só a Direção cancela." };
  if (para === "aberto" && p.valor_final == null) return { ok: false, motivo: "Defina o valor final na Precificação." };
  if (para === "aberto" && !dir) return { ok: false, motivo: "A Direção libera a adesão ao escolher o valor final." };
  if (para === "em_cobranca") return dir || fin || coord ? { ok: true } : { ok: false };
  return dir || coord ? { ok: true } : { ok: false, motivo: "Sem permissão." };
}
