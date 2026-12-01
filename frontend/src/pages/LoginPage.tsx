import { useState, type FormEvent } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, Lock, ShieldCheck, Ticket, User as UserIcon } from 'lucide-react';
import { api, setToken, type User } from '../api/client';

interface Props {
  onSuccess: (user: User) => void;
}

export function LoginPage({ onSuccess }: Props) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [method, setMethod] = useState<'local' | 'ad'>('local');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.login(username, password, method);
      setToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao entrar');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-[#F4F6F9] lg:grid-cols-12">
      {/* Left Brand Column (Desktop) */}
      <div className="hidden lg:col-span-5 lg:flex lg:flex-col lg:justify-between bg-slate-900 p-12 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
            <Ticket className="h-5 w-5" />
          </div>
          <div>
            <span className="block text-lg font-extrabold tracking-tight">FilaFácil</span>
            <span className="block text-xs text-slate-400">Gestão Inteligente de Filas</span>
          </div>
        </div>

        <div className="space-y-6 max-w-md">
          <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-white">
            Atendimento fluido, organizado e em tempo real.
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Centralize triagem, emissão térmica, mesa do atendente, painel de chamadas com voz e monitoramento da operação em um só lugar.
          </p>
          <div className="space-y-3 pt-2 border-t border-slate-800 text-xs text-slate-300">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-blue-400 shrink-0" />
              <span>Priorização dinâmica com trilha de auditoria LGPD</span>
            </div>
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-4 w-4 text-blue-400 shrink-0" />
              <span>Autenticação local ou integrada ao Active Directory</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">FilaFácil Go • Plataforma de Atendimento ao Cidadão</p>
      </div>

      {/* Right Login Surface */}
      <div className="flex items-center justify-center px-5 py-10 lg:col-span-7">
        <div className="w-full max-w-[420px] space-y-6">
          {/* Mobile Brand Header */}
          <div className="flex items-center justify-center gap-2.5 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white">
              <Ticket className="h-5 w-5" />
            </div>
            <span className="text-xl font-extrabold tracking-tight text-slate-900">FilaFácil</span>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-8 shadow-sm">
            <div className="mb-6">
              <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Entrar na sua conta</h2>
              <p className="mt-1 text-sm text-slate-500">Informe suas credenciais para acessar a operação</p>
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-slate-600">Método de acesso</span>
                <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setMethod('local')}
                    className={`rounded-lg py-2 text-xs font-semibold transition ${
                      method === 'local'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Conta Local
                  </button>
                  <button
                    type="button"
                    onClick={() => setMethod('ad')}
                    className={`rounded-lg py-2 text-xs font-semibold transition ${
                      method === 'ad'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Active Directory
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="login-username" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Usuário
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/10"
                    placeholder={method === 'ad' ? 'usuario.dominio' : 'admin'}
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Senha
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/10"
                    placeholder="••••••••"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-blue-700 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-50"
              >
                {loading ? 'Entrando...' : 'Entrar no sistema'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
