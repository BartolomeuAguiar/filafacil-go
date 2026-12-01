import { Component, useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { BarChart3, Calendar, FileSpreadsheet, Headset, LogOut, Monitor, Settings2, ShieldCheck, Sliders, Smartphone, Tag, Ticket, Users } from 'lucide-react';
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
import { VersaoPage } from './pages/VersaoPage';
import { PainelTVPage } from './pages/PainelTVPage';
import { ValidarSenhaPage } from './pages/ValidarSenhaPage';
import { TotemPage } from './pages/TotemPage';
import { AuditoriaPage } from './pages/AuditoriaPage';

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string }> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(err: Error) {
    return { hasError: true, message: err.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
          <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm space-y-3">
            <h2 className="text-lg font-bold text-rose-700">Erro inesperado na interface</h2>
            <p className="text-sm text-slate-600">{this.state.message}</p>
            <button onClick={() => window.location.reload()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
              Recarregar
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener('filafacil:unauthorized', onUnauthorized);
    if (!getToken()) {
      setChecking(false);
    } else {
      api.me().then(setUser).catch(() => setToken(null)).finally(() => setChecking(false));
    }
    return () => window.removeEventListener('filafacil:unauthorized', onUnauthorized);
  }, []);

  function logout() {
    setToken(null);
    setUser(null);
  }

  if (checking) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Carregando...</div>;
  }

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          <Route path="/painel" element={<PainelTVPage />} />
          <Route path="/totem" element={<TotemPage />} />
          <Route path="/validar" element={<ValidarSenhaPage />} />
          <Route
            path="/*"
            element={
              !user ? (
                <LoginPage onSuccess={setUser} />
              ) : (
                <div className="min-h-screen bg-slate-50">
                  <header className="no-print border-b border-slate-200 bg-white">
                    <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="text-lg font-bold text-blue-600">FilaFácil Go</span>
                        <nav className="flex flex-wrap items-center gap-3 text-sm font-medium text-slate-600">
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
                          <Link to="/auditoria" className="inline-flex items-center gap-1 hover:text-blue-600">
                            <ShieldCheck className="h-4 w-4" /> Auditoria
                          </Link>
                          <Link to="/versao" className="inline-flex items-center gap-1 hover:text-blue-600">
                            <Tag className="h-4 w-4" /> Versão
                          </Link>
                          <Link to="/painel" target="_blank" className="inline-flex items-center gap-1 hover:text-blue-600">
                            <Monitor className="h-4 w-4" /> Painel TV
                          </Link>
                          <Link to="/totem" target="_blank" className="inline-flex items-center gap-1 hover:text-blue-600">
                            <Smartphone className="h-4 w-4" /> Totem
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
                      <Route path="/configuracoes" element={<ConfiguracoesPage user={user} />} />
                      <Route path="/auditoria" element={<AuditoriaPage />} />
                      <Route path="/versao" element={<VersaoPage />} />
                      <Route path="*" element={<Navigate to="/dashboard" replace />} />
                    </Routes>
                  </main>
                </div>
              )
            }
          />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
export default App;
