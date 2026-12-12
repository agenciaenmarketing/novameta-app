import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { db, mudou } from "@/data";
import type { Usuario } from "@/data/backend";
import type { Papel } from "@/lib/types";

export interface Permissoes {
  coordenacao: boolean;
  financeiro: boolean;
  direcao: boolean;
  /** Editar respostas, autorização, presença, alunos, turmas, criar passeio */
  editarPedagogico: boolean;
  /** Ver todas as respostas (Financeiro vê só Sim) */
  verPedagogicoCompleto: boolean;
  /** Ver valores e editar cobranças */
  financeiroCompleto: boolean;
  /** Precificação, fechamento, consolidado, usuários */
  exclusivoDirecao: boolean;
  /** Professor(a): só o modo presença das próprias turmas. */
  professor: boolean;
  soProfessor: boolean;
}

interface Ctx {
  usuario: Usuario | null;
  carregando: boolean;
  pode: Permissoes;
  temPapel: (p: Papel) => boolean;
  sair: () => Promise<void>;
  atualizar: () => Promise<void>;
}

const AuthCtx = createContext<Ctx | null>(null);

export function permissoesDe(papeis: Papel[]): Permissoes {
  const c = papeis.includes("coordenacao");
  const f = papeis.includes("financeiro");
  const d = papeis.includes("direcao");
  const prof = papeis.includes("professor");
  return {
    professor: prof,
    soProfessor: prof && !c && !f && !d,
    coordenacao: c, financeiro: f, direcao: d,
    editarPedagogico: c || d,
    verPedagogicoCompleto: c || d,
    financeiroCompleto: f || d,
    exclusivoDirecao: d,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [carregando, setCarregando] = useState(true);

  const atualizar = useCallback(async () => {
    try {
      setUsuario(await db.usuarioAtual());
    } finally {
      setCarregando(false);
      mudou();
    }
  }, []);

  useEffect(() => {
    atualizar();
    return db.aoMudarSessao(atualizar);
  }, [atualizar]);

  const valor = useMemo<Ctx>(() => {
    const papeis = usuario?.papeis ?? [];
    return {
      usuario, carregando, pode: permissoesDe(papeis),
      temPapel: (p) => papeis.includes(p),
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
