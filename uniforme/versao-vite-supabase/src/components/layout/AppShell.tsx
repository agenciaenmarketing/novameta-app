import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3, Boxes, ClipboardList, Factory, Monitor, FlaskConical, History, LogOut, Menu, Moon, Package, PackageCheck, Settings2, ShoppingCart,
  Sun, Timer, Truck, UserCog, Users, Wallet, X,
} from "lucide-react";
import { useAuth } from "@/auth/AuthContext";
import { db, useBase } from "@/data";
import { DEMO_USUARIOS } from "@/data/seed";
import { PAPEIS } from "@/lib/constantes";
import { cn } from "@/lib/utils";
import { useComputador } from "@/lib/tela";
import { Carregando, Erro, Logo, Vazio } from "../comum";
import { Button } from "../ui/button";

type Item = { to: string; rotulo: string; icone: typeof Package; ver: boolean; badge?: number; badgeTom?: "vermelho" | "amarelo" };

function usarTema(): [boolean, () => void] {
  const [escuro, setEscuro] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    document.documentElement.classList.toggle("dark", escuro);
    try { localStorage.setItem("novameta-tema", escuro ? "escuro" : "claro"); } catch { /* */ }
  }, [escuro]);
  return [escuro, () => setEscuro((e) => !e)];
}

export function AppShell() {
  const { usuario, pode, sair } = useAuth();
  const { base, calc, erro } = useBase();
  const [aberto, setAberto] = useState(false);
  const [escuro, alternarTema] = usarTema();
  const nav = useNavigate();
  const loc = useLocation();
  const computador = useComputador();
  useEffect(() => setAberto(false), [loc.pathname]);

  const prz = calc?.prz;
  const grupos: { titulo: string; itens: Item[] }[] = [
    {
      titulo: "Atendimento",
      itens: [
        { to: "/venda", rotulo: "Nova venda", icone: ShoppingCart, ver: true },
        { to: "/encomendas", rotulo: "Encomendas", icone: Package, ver: true, badge: (prz?.atrasadas.length || prz?.prontas.length) ?? 0, badgeTom: prz?.atrasadas.length ? "vermelho" : "amarelo" },
        { to: "/chegada", rotulo: "Chegada de peças", icone: Truck, ver: pode.direcao, badge: calc?.abertosPO.length ?? 0, badgeTom: prz?.poAtrasados.length ? "vermelho" : "amarelo" },
        { to: "/historico", rotulo: "Histórico", icone: History, ver: true },
      ],
    },
    {
      titulo: "Apoio",
      itens: [
        { to: "/estoque", rotulo: "Estoque", icone: Boxes, ver: true },
        { to: "/alunos", rotulo: "Alunos", icone: Users, ver: true },
        { to: "/compras", rotulo: "Compras", icone: ClipboardList, ver: pode.direcao, badge: calc?.sugSkus ?? 0, badgeTom: "amarelo" },
        { to: "/fornecedores", rotulo: "Fornecedores", icone: Factory, ver: true },
        { to: "/prazos", rotulo: "Prazos e entregas", icone: Timer, ver: true },
      ],
    },
    {
      titulo: "Direção",
      itens: [
        { to: "/painel", rotulo: "Painel", icone: BarChart3, ver: pode.direcao, badge: (prz?.atrasadas.length ?? 0) + (prz?.poAtrasados.length ?? 0) + (calc?.contasVencidas.length ?? 0), badgeTom: "vermelho" },
        { to: "/financeiro", rotulo: "Financeiro e DRE", icone: Wallet, ver: pode.direcao, badge: calc?.contasVencidas.length ?? 0, badgeTom: "vermelho" },
        { to: "/cadastros", rotulo: "Produtos e preços", icone: PackageCheck, ver: pode.direcao },
        { to: "/usuarios", rotulo: "Usuários", icone: UserCog, ver: pode.direcao },
        { to: "/configuracoes", rotulo: "Configurações", icone: Settings2, ver: pode.direcao },
      ],
    },
  ];
  const ordem = (pode.direcao ? [grupos[2], grupos[0], grupos[1]] : grupos.slice(0, 2))
    .map((g) => ({ ...g, itens: computador ? g.itens : g.itens.filter((i) => i.to === "/venda") }))
    .filter((g) => g.itens.some((i) => i.ver));
  const soComputador = !computador && !["/", "/venda"].includes(loc.pathname);

  const menu = (
    <nav className="-mr-2 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-2">
      {ordem.map((g) => (
        <div key={g.titulo} className="flex flex-col gap-0.5">
          <p className="px-3 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-white/40">{g.titulo}</p>
          {g.itens.filter((i) => i.ver).map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              className={({ isActive }) =>
                cn("flex items-center gap-3 rounded-md px-3 py-[5px] text-sm font-medium transition-colors",
                  isActive ? "bg-marca-amarelo text-marca-grafite" : "text-white/80 hover:bg-white/10 hover:text-white")
              }
            >
              <i.icone className="h-4 w-4 shrink-0" />
              <span className="truncate">{i.rotulo}</span>
              {!!i.badge && (
                <span className={cn("ml-auto rounded-full px-1.5 text-[11px] font-semibold tabular-nums", i.badgeTom === "vermelho" ? "bg-marca-rosa text-white" : "bg-marca-laranja text-marca-grafite")}>{i.badge}</span>
              )}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );

  const rodape = (
    <div className="shrink-0 space-y-2 border-t border-white/10 pt-3">
      {db.modo === "demo" && (
        <div className="rounded-md bg-white/5 p-2">
          <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-marca-amarelo">
            <FlaskConical className="h-3 w-3" /> Ambiente de teste
          </p>
          <select
            className="w-full rounded bg-white/10 px-2 py-1 text-xs text-white"
            value={usuario?.profile.id}
            onChange={(e) => { db.trocarUsuarioDemo?.(e.target.value); nav("/"); }}
            aria-label="Trocar usuário"
          >
            {DEMO_USUARIOS.map((u) => (
              <option key={u.profile.id} value={u.profile.id} className="text-black">{u.profile.nome.split(" ")[0]} · {PAPEIS[u.papel]}</option>
            ))}
          </select>
          <button className="mt-1.5 text-[11px] text-white/60 underline hover:text-white" onClick={() => { db.resetarDemo?.(); nav("/"); }}>Restaurar dados de exemplo</button>
        </div>
      )}
      <div className="flex items-center gap-1 text-white">
        <div className="min-w-0 flex-1 text-sm">
          <p className="truncate font-medium">{usuario?.profile.nome}</p>
          <p className="truncate text-xs text-white/60">{usuario?.papeis.map((p) => PAPEIS[p]).join(" · ")}</p>
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-white/80 hover:bg-white/10 hover:text-white" onClick={alternarTema} aria-label={escuro ? "Tema claro" : "Tema escuro"} title={escuro ? "Tema claro" : "Tema escuro"}>
          {escuro ? <Sun /> : <Moon />}
        </Button>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-white/80 hover:bg-white/10 hover:text-white" onClick={sair} aria-label="Sair" title="Sair">
          <LogOut />
        </Button>
      </div>
    </div>
  );

  const marca = (
    <div className="flex items-center gap-2">
      <Logo />
      <div className="leading-tight text-white">
        <p className="text-sm font-semibold">Colégio Nova Meta</p>
        <p className="text-xs text-white/60">Uniformes</p>
      </div>
    </div>
  );

  return (
    <div className={cn("min-h-screen", computador && "lg:flex")}>
      <aside className={cn("no-print hidden w-60 shrink-0 flex-col gap-4 bg-marca-grafite p-4", computador && "lg:sticky lg:top-0 lg:flex lg:h-screen")}>
        {marca}
        {menu}
        {rodape}
      </aside>

      <header className={cn("no-print sticky top-0 z-40 flex h-14 items-center justify-between bg-marca-grafite px-4", computador && "lg:hidden")}>
        <div className="flex items-center gap-2 text-white">
          <Logo className="h-8 w-8" />
          <span className="text-sm font-semibold">Uniformes · Nova Meta</span>
        </div>
        <button className="text-white" onClick={() => setAberto(true)} aria-label="Abrir menu"><Menu /></button>
      </header>
      {aberto && (
        <div className={cn("fixed inset-0 z-50", computador && "lg:hidden")}>
          <div className="absolute inset-0 bg-black/50" onClick={() => setAberto(false)} />
          <div className="absolute right-0 top-0 flex h-full w-72 flex-col gap-6 overflow-y-auto bg-marca-grafite p-4">
            <button className="self-end text-white" onClick={() => setAberto(false)} aria-label="Fechar menu"><X /></button>
            {menu}
            {rodape}
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-7xl">
          {erro && !base ? <Erro msg={`Não foi possível carregar os dados: ${erro}`} /> : !base || !calc ? <Carregando texto="Carregando uniformes…" /> : soComputador ? (
            <Vazio
              icone={<Monitor className="h-8 w-8" />}
              titulo="Disponível no computador"
              descricao="No celular e no tablet o sistema abre só a tela de vendas. Encomendas, estoque, compras, relatórios e cadastros ficam no computador da secretaria."
              acao={<Button variant="marca" asChild><Link to="/venda">Ir para Nova venda</Link></Button>}
            />
          ) : <Outlet />}
        </div>
      </main>
    </div>
  );
}
