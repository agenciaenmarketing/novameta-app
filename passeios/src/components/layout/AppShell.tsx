import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { CalendarHeart, Calculator, Home, LayoutDashboard, LayoutGrid, LogOut, Menu, Moon, School, Settings, Sun, Users, UserCog, X, FlaskConical } from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { db } from "@/data";
import { DEMO_USUARIOS } from "@/data/seed";
import { PAPEIS } from "@/lib/rotulos";
import { cn } from "@/lib/utils";
import { Logo } from "../comum";
import { Button } from "../ui/button";

export function AppShell() {
  const { usuario, pode, sair } = useAuth();
  const [aberto, setAberto] = useState(false);
  const [escuro, setEscuro] = useState(() => document.documentElement.classList.contains("dark"));
  const alternarTema = () => {
    const novo = !escuro;
    document.documentElement.classList.toggle("dark", novo);
    try { localStorage.setItem("novameta-tema", novo ? "escuro" : "claro"); } catch { /* */ }
    setEscuro(novo);
  };
  const nav = useNavigate();

  const itens = [
    { to: "/", rotulo: "Início", icone: Home, ver: true },
    { to: "/passeios", rotulo: "Eventos", icone: CalendarHeart, ver: !pode.soProfessor },
    { to: "/alunos", rotulo: "Alunos", icone: Users, ver: !pode.soProfessor },
    { to: "/turmas", rotulo: "Turmas", icone: School, ver: !pode.soProfessor },
    { to: "/simulador", rotulo: "Simulador de preço", icone: Calculator, ver: pode.direcao },
    { to: "/painel", rotulo: "Relatórios", icone: LayoutDashboard, ver: pode.direcao },
    { to: "/usuarios", rotulo: "Usuários", icone: UserCog, ver: pode.direcao },
    { to: "/configuracoes", rotulo: "Configurações", icone: Settings, ver: pode.direcao },
  ].filter((i) => i.ver);

  const menu = (
    <nav className="flex flex-col gap-1">
      {itens.map((i) => (
        <NavLink
          key={i.to}
          to={i.to}
          end={i.to === "/"}
          onClick={() => setAberto(false)}
          className={({ isActive }) =>
            cn("flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
              isActive ? "bg-lateral-hi text-white shadow-[inset_3px_0_0_#FFF200]" : "text-[#D6D2EC] hover:bg-lateral-hi hover:text-white")
          }
        >
          <i.icone className="h-4 w-4" /> {i.rotulo}
        </NavLink>
      ))}
    </nav>
  );

  const rodape = (
    <div className="mt-auto space-y-3 border-t border-white/10 pt-4">
      {db.modo === "demo" && (
        <div className="rounded-md bg-white/5 p-2">
          <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-marca-amarelo">
            <FlaskConical className="h-3 w-3" /> Modo demonstração
          </p>
          <select
            className="w-full rounded bg-white/10 px-2 py-1 text-xs text-white"
            value={usuario?.profile.id}
            onChange={(e) => { db.trocarUsuarioDemo?.(e.target.value); nav("/"); }}
            aria-label="Trocar perfil"
          >
            {DEMO_USUARIOS.map((u) => (
              <option key={u.profile.id} value={u.profile.id} className="text-black">{PAPEIS[u.papel]}</option>
            ))}
          </select>
        </div>
      )}
      <div className="text-sm text-white">
        <p className="truncate font-medium">{usuario?.profile.nome}</p>
        <p className="truncate text-xs text-white/60">{usuario?.papeis.map((p) => PAPEIS[p]).join(" · ")}</p>
      </div>
      {db.modo !== "demo" && (
        <Button asChild variant="ghost" size="sm" className="w-full justify-start text-white/80 hover:bg-white/10 hover:text-white">
          <a href="/"><LayoutGrid /> Portal</a>
        </Button>
      )}
      <Button variant="ghost" size="sm" className="w-full justify-start text-white/80 hover:bg-white/10 hover:text-white" onClick={alternarTema}>
        {escuro ? <Sun /> : <Moon />} {escuro ? "Tema claro" : "Tema escuro"}
      </Button>
      <Button variant="ghost" size="sm" className="w-full justify-start text-white/80 hover:bg-white/10 hover:text-white" onClick={sair}>
        <LogOut /> Sair
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="no-print hidden w-60 shrink-0 flex-col gap-6 bg-lateral p-4 lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex items-center gap-2">
          <Logo />
          <div className="leading-tight text-white">
            <p className="font-display text-lg font-bold">Nova Meta Eventos</p>
            <p className="text-[10.5px] uppercase tracking-[0.12em] text-[#9A95BE]">Colégio Nova Meta</p>
          </div>
        </div>
        {menu}
        {rodape}
      </aside>

      <header className="no-print sticky top-0 z-40 flex h-14 items-center justify-between bg-lateral px-4 lg:hidden">
        <div className="flex items-center gap-2 text-white">
          <Logo className="h-8 w-8" />
          <span className="font-display text-base font-bold">Nova Meta Eventos</span>
        </div>
        <button className="text-white" onClick={() => setAberto(true)} aria-label="Abrir menu"><Menu /></button>
      </header>
      {aberto && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setAberto(false)} />
          <div className="absolute right-0 top-0 flex h-full w-72 flex-col gap-6 bg-lateral p-4">
            <button className="self-end text-white" onClick={() => setAberto(false)} aria-label="Fechar menu"><X /></button>
            {menu}
            {rodape}
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-7xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
