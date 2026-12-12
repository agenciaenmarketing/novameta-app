import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { db, limparBase, recarregarBase } from "@/data";
import type { Usuario } from "@/data/backend";

export interface Permissoes {
  direcao: boolean;
  vendedor: boolean;
  /** Tem algum papel ativo (vendedor ou direção). */
  equipe: boolean;
}

interface Ctx {
  usuario: Usuario | null;
  carregando: boolean;
  pode: Permissoes;
  sair: () => Promise<void>;
  atualizar: () => Promise<void>;
}

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(true);

  const atualizar = useCallback(async () => {
    try {
      const u = await db.usuarioAtual();
      setUsuario((antes) => {
        if (antes?.profile.id !== u?.profile.id || antes?.papeis.join() !== u?.papeis.join()) {
          limparBase();
          if (u?.papeis.length) recarregarBase();
        }
        return u;
      });
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    atualizar();
    return db.aoMudarSessao(atualizar);
  }, [atualizar]);

  const valor = useMemo<Ctx>(() => {
    const papeis = usuario?.papeis ?? [];
    return {
      usuario, carregando,
      pode: { direcao: papeis.includes("direcao"), vendedor: papeis.includes("vendedor"), equipe: papeis.length > 0 },
      sair: () => db.sair(),
      atualizar,
    };
  }, [usuario, carregando, atualizar]);

  return <AuthCtx.Provider value={valor}>{children}</AuthCtx.Provider>;
}

export function useAuth(): Ctx {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("useAuth fora do AuthProvider");
  return c;
}
