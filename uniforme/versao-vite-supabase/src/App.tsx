import { useState, type ReactNode } from "react";
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { AppShell } from "./components/layout/AppShell";
import { Carregando } from "./components/comum";
import { precisaDefinirSenha } from "./data/supabaseBackend";
import { useComputador } from "./lib/tela";
import Login from "./pages/Login";
import DefinirSenha from "./pages/DefinirSenha";
import NovaVenda from "./pages/NovaVenda";
import Encomendas from "./pages/Encomendas";
import Chegada from "./pages/Chegada";
import Historico from "./pages/Historico";
import Estoque from "./pages/Estoque";
import Alunos from "./pages/Alunos";
import Compras from "./pages/Compras";
import Prazos from "./pages/Prazos";
import Painel from "./pages/Painel";
import Financeiro from "./pages/Financeiro";
import Cadastros from "./pages/Cadastros";
import Fornecedores from "./pages/Fornecedores";
import Configuracoes from "./pages/Configuracoes";
import Usuarios from "./pages/Usuarios";

function Protegido({ children, direcao }: { children: ReactNode; direcao?: boolean }) {
  const { usuario, carregando, pode } = useAuth();
  const [senhaPendente, setSenhaPendente] = useState(precisaDefinirSenha);
  if (carregando) return <Carregando />;
  if (!usuario) return <Navigate to="/login" replace />;
  if (senhaPendente) return <DefinirSenha onPronto={() => setSenhaPendente(false)} />;
  if (!pode.equipe) {
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <h1 className="text-lg font-semibold">Acesso pendente</h1>
        <p className="mt-2 text-sm text-muted-foreground">Sua conta ainda não tem um perfil de acesso (ou foi desativada). Peça à Direção para liberar.</p>
      </div>
    );
  }
  if (direcao && !pode.direcao) return <Navigate to="/" replace />;
  return <>{children}</>;
}

function Inicio() {
  const { pode } = useAuth();
  const computador = useComputador();
  return <Navigate to={pode.direcao && computador ? "/painel" : "/venda"} replace />;
}

// Hospedagem estática sem reescrita de rotas (ex.: ambiente de teste publicado): VITE_HASH_ROUTER=1.
const Router = import.meta.env.VITE_HASH_ROUTER ? HashRouter : BrowserRouter;

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<Protegido><AppShell /></Protegido>}>
            <Route path="/" element={<Inicio />} />
            <Route path="/venda" element={<NovaVenda />} />
            <Route path="/encomendas" element={<Encomendas />} />
            <Route path="/chegada" element={<Protegido direcao><Chegada /></Protegido>} />
            <Route path="/historico" element={<Historico />} />
            <Route path="/estoque" element={<Estoque />} />
            <Route path="/alunos" element={<Alunos />} />
            <Route path="/compras" element={<Protegido direcao><Compras /></Protegido>} />
            <Route path="/prazos" element={<Prazos />} />
            <Route path="/fornecedores" element={<Fornecedores />} />
            <Route path="/painel" element={<Protegido direcao><Painel /></Protegido>} />
            <Route path="/financeiro" element={<Protegido direcao><Financeiro /></Protegido>} />
            <Route path="/cadastros" element={<Protegido direcao><Cadastros /></Protegido>} />
            <Route path="/configuracoes" element={<Protegido direcao><Configuracoes /></Protegido>} />
            <Route path="/usuarios" element={<Protegido direcao><Usuarios /></Protegido>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Router>
      <Toaster richColors position="top-center" />
    </AuthProvider>
  );
}
