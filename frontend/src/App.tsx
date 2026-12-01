import { Component, useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { api, getToken, setToken, type User } from './api/client';
import { AppShell } from './components/AppShell';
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
        <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] p-6">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900">Algo deu errado na interface</h2>
              <p className="text-sm text-slate-500">{this.state.message}</p>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
            >
              <RotateCw className="h-4 w-4" /> Recarregar página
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
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9]">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-medium text-slate-600 shadow-xs">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-blue-700" />
          Carregando FilaFácil...
        </div>
      </div>
    );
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
                <AppShell user={user} onLogout={logout}>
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
                </AppShell>
              )
            }
          />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
export default App;
