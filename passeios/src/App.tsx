import { BrowserRouter, HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { AppShell } from "./components/layout/AppShell";
import { Carregando } from "./components/comum";
import Login from "./pages/Login";
import Inicio from "./pages/Inicio";
import { lazy as reactLazy, Suspense, useState, type ReactNode } from "react";
import type React from "react";
import DefinirSenha from "./pages/DefinirSenha";

// Páginas carregadas sob demanda: o início abre rápido e cada tela baixa só o que usa.
// Depois de uma publicação os arquivos antigos somem: se a aba aberta pedir um, recarrega uma vez.
function lazy<T extends React.ComponentType<any>>(f: () => Promise<{ default: T }>) {
  return reactLazy(() => f().then((m) => { sessionStorage.removeItem("nm-recarregou"); return m; }, (e) => {
    if (!sessionStorage.getItem("nm-recarregou")) { sessionStorage.setItem("nm-recarregou", "1"); location.reload(); return new Promise<never>(() => {}); }
    throw e;
  }));
}
const Passeios = lazy(() => import("./pages/Passeios"));
const PasseioForm = lazy(() => import("./pages/PasseioForm"));
const PasseioDetalhe = lazy(() => import("./pages/PasseioDetalhe"));
const Alunos = lazy(() => import("./pages/Alunos"));
const Turmas = lazy(() => import("./pages/Turmas"));
const PainelDirecao = lazy(() => import("./pages/PainelDirecao"));
const Configuracoes = lazy(() => import("./pages/Configuracoes"));
const Simulador = lazy(() => import("./pages/Simulador"));
import { precisaDefinirSenha } from "./data/senha";

function Protegido({ children, direcao, professor }: { children: ReactNode; direcao?: boolean; professor?: boolean }) {
  const { usuario, carregando, pode } = useAuth();
  const [senhaPendente, setSenhaPendente] = useState(precisaDefinirSenha);
  if (carregando) return <Carregando />;
  if (!usuario) return <Navigate to="/login" replace />;
  if (senhaPendente) return <DefinirSenha onPronto={() => setSenhaPendente(false)} />;
  if (!usuario.papeis.length) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <h1 className="text-lg font-semibold">Acesso pendente</h1>
        <p className="mt-2 text-sm text-muted-foreground">Sua conta ainda não tem um perfil de acesso (ou foi desativada). Peça à Direção para liberar.</p>
      </div>
    );
  }
  if (direcao && !pode.direcao) return <Navigate to="/" replace />;
  // Professor(a) só usa o início.
  if (pode.soProfessor && !professor) return <Navigate to="/" replace />;
  return <Suspense fallback={<Carregando />}>{children}</Suspense>;
}

// Hospedagem estática sem reescrita de rotas (ex.: demo publicada): VITE_HASH_ROUTER=1.
const Router = import.meta.env.VITE_HASH_ROUTER ? HashRouter : BrowserRouter;
// Publicado em subpasta (ex.: novameta.app/passeios/): as rotas partem dela.
const basename = import.meta.env.VITE_HASH_ROUTER ? undefined : import.meta.env.BASE_URL.replace(/\/$/, "") || undefined;

export default function App() {
  return (
    <AuthProvider>
      <Router basename={basename}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<Protegido professor><AppShell /></Protegido>}>
            <Route path="/" element={<Inicio />} />
            <Route path="/passeios" element={<Protegido><Passeios /></Protegido>} />
            <Route path="/passeios/novo" element={<Protegido><PasseioForm /></Protegido>} />
            <Route path="/passeios/:id" element={<Protegido><PasseioDetalhe /></Protegido>} />
            <Route path="/passeios/:id/editar" element={<Protegido><PasseioForm /></Protegido>} />
            <Route path="/alunos" element={<Protegido><Alunos /></Protegido>} />
            <Route path="/turmas" element={<Protegido><Turmas /></Protegido>} />
            <Route path="/simulador" element={<Protegido direcao><Simulador /></Protegido>} />
            <Route path="/painel" element={<Protegido direcao><PainelDirecao /></Protegido>} />
            <Route path="/configuracoes" element={<Protegido direcao><Configuracoes /></Protegido>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Router>
      <Toaster richColors position="top-center" />
    </AuthProvider>
  );
}
