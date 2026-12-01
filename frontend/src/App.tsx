import { useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { BarChart3, Calendar, FileSpreadsheet, Headset, LogOut, Monitor, Settings2, Sliders, Ticket, Users } from 'lucide-react';
import { api, getToken, setToken, type User } from './api/client';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { TriagemPage } from './pages/TriagemPage';
import { AtendimentoPage } from './pages/AtendimentoPage';
import { CadastrosPage } from './pages/CadastrosPage';
import { RelatoriosPage } from './pages/RelatoriosPage';
import { AgendamentoPage } from './pages/AgendamentoPage';
import { ClientesPage } from './pages/ClientesPage';
import { ConfiguracoesPage } from './pages/ConfiguracoesPage';
import { PainelTVPage } from './pages/PainelTVPage';
import { ValidarSenhaPage } from './pages/ValidarSenhaPage';

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (!getToken()) {
      setChecking(false);
      return;
    }
    api.me().then(setUser).catch(() => setToken(null)).finally(() => setChecking(false));
  }, []);

  function logout() {
    setToken(null);
    setUser(null);
  }

  if (checking) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Carregando...</div>;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/painel" element={<PainelTVPage />} />
        <Route path="/validar" element={<ValidarSenhaPage />} />
        <Route
          path="/*"
          element={
            !user ? (
              <LoginPage onSuccess={setUser} />
            ) : (
              <div className="min-h-screen bg-slate-50">
                <header className="border-b border-slate-200 bg-white">
                  <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-5">
                      <span className="text-lg font-bold text-blue-600">FilaFácil Go</span>
                      <nav className="flex flex-wrap items-center gap-3.5 text-sm font-medium text-slate-600">
                        <Link to="/dashboard" className="inline-flex items-center gap-1 hover:text-blue-600">
                          <BarChart3 className="h-4 w-4" /> Dashboard
                        </Link>
                        <Link to="/triagem" className="inline-flex items-center gap-1 hover:text-blue-600">
                          <Ticket className="h-4 w-4" /> Triagem
                        </Link>
                        <Link to="/atendimento" className="inline-flex items-center gap-1 hover:text-blue-600">
                          <Headset className="h-4 w-4" /> Atendimento
                        </Link>
                        <Link to="/agendamentos" className="inline-flex items-center gap-1 hover:text-blue-600">
                          <Calendar className="h-4 w-4" /> Agendamentos
                        </Link>
                        <Link to="/clientes" className="inline-flex items-center gap-1 hover:text-blue-600">
                          <Users className="h-4 w-4" /> Clientes
                        </Link>
                        <Link to="/relatorios" className="inline-flex items-center gap-1 hover:text-blue-600">
                          <FileSpreadsheet className="h-4 w-4" /> Relatórios
                        </Link>
                        <Link to="/cadastros" className="inline-flex items-center gap-1 hover:text-blue-600">
                          <Settings2 className="h-4 w-4" /> Cadastros
                        </Link>
                        <Link to="/configuracoes" className="inline-flex items-center gap-1 hover:text-blue-600">
                          <Sliders className="h-4 w-4" /> Configs
                        </Link>
                        <Link to="/painel" target="_blank" className="inline-flex items-center gap-1 hover:text-blue-600">
                          <Monitor className="h-4 w-4" /> Painel TV
                        </Link>
                      </nav>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-slate-500">{user.nome_completo || user.username}</span>
                      <button
                        onClick={logout}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <LogOut className="h-3.5 w-3.5" /> Sair
                      </button>
                    </div>
                  </div>
                </header>
                <main className="mx-auto max-w-7xl px-4 py-8">
                  <Routes>
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/triagem" element={<TriagemPage />} />
                    <Route path="/atendimento" element={<AtendimentoPage user={user} />} />
                    <Route path="/agendamentos" element={<AgendamentoPage />} />
                    <Route path="/clientes" element={<ClientesPage />} />
                    <Route path="/relatorios" element={<RelatoriosPage />} />
                    <Route path="/cadastros" element={<CadastrosPage />} />
                    <Route path="/configuracoes" element={<ConfiguracoesPage />} />
                    <Route path="*" element={<Navigate to="/dashboard" replace />} />
                  </Routes>
                </main>
              </div>
            )
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
export default App;
