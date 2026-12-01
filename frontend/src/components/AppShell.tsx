import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowUpRight,
  BarChart3,
  Calendar,
  FileSpreadsheet,
  Headset,
  LogOut,
  Menu,
  Monitor,
  Settings2,
  ShieldCheck,
  Sliders,
  Smartphone,
  Tag,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import type { User } from '../api/client';

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  external?: boolean;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Operação',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: BarChart3 },
      { to: '/triagem', label: 'Triagem', icon: Ticket },
      { to: '/atendimento', label: 'Atendimento', icon: Headset },
      { to: '/agendamentos', label: 'Agendamentos', icon: Calendar },
      { to: '/clientes', label: 'Clientes', icon: Users },
    ],
  },
  {
    title: 'Gestão',
    items: [
      { to: '/relatorios', label: 'Relatórios', icon: FileSpreadsheet },
      { to: '/cadastros', label: 'Cadastros', icon: Settings2 },
      { to: '/configuracoes', label: 'Configurações', icon: Sliders },
      { to: '/auditoria', label: 'Auditoria', icon: ShieldCheck },
      { to: '/versao', label: 'Versão', icon: Tag },
    ],
  },
  {
    title: 'Telas Externas',
    items: [
      { to: '/painel', label: 'Painel TV', icon: Monitor, external: true },
      { to: '/totem', label: 'Totem Autoatendimento', icon: Smartphone, external: true },
    ],
  },
];

const ROUTE_META: Record<string, { section: string; title: string }> = {
  '/dashboard': { section: 'Operação', title: 'Dashboard & Monitor' },
  '/triagem': { section: 'Operação', title: 'Triagem / Emissão de Senhas' },
  '/atendimento': { section: 'Operação', title: 'Mesa de Atendimento' },
  '/agendamentos': { section: 'Operação', title: 'Agendamentos & Check-in' },
  '/clientes': { section: 'Operação', title: 'Clientes & Cidadãos' },
  '/relatorios': { section: 'Gestão', title: 'Relatórios' },
  '/cadastros': { section: 'Gestão', title: 'Cadastros & Estrutura' },
  '/configuracoes': { section: 'Gestão', title: 'Configurações' },
  '/auditoria': { section: 'Gestão', title: 'Auditoria (LGPD)' },
  '/versao': { section: 'Gestão', title: 'Versão do Sistema' },
};

interface AppShellProps {
  user: User;
  onLogout: () => void;
  children: ReactNode;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AppShell({ user, onLogout, children }: AppShellProps) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const displayName = user.nome_completo || user.username;
  const initials = getInitials(displayName);
  const currentMeta = ROUTE_META[location.pathname] || { section: 'FilaFácil', title: 'Sistema de Filas' };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-white border-r border-slate-200/80">
      {/* Brand header */}
      <div className="flex h-16 shrink-0 items-center justify-between px-5 border-b border-slate-100">
        <Link to="/dashboard" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-700 text-white shadow-xs transition group-hover:bg-blue-800">
            <Ticket className="h-4.5 w-4.5" />
          </div>
          <div className="leading-tight">
            <span className="block text-[15px] font-extrabold tracking-tight text-slate-900">FilaFácil</span>
            <span className="block text-[11px] font-medium text-slate-400">Gestão de Atendimento</span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          aria-label="Fechar menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6" aria-label="Navegação principal">
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {group.title}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = !item.external && location.pathname === item.to;
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      target={item.external ? '_blank' : undefined}
                      rel={item.external ? 'noopener noreferrer' : undefined}
                      className={`group flex items-center justify-between rounded-xl px-3 py-2 text-[13.5px] transition-colors ${
                        active
                          ? 'bg-blue-50 font-semibold text-blue-700'
                          : 'font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`h-4 w-4 shrink-0 transition-colors ${
                            active ? 'text-blue-700' : 'text-slate-400 group-hover:text-slate-600'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.external && (
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-600" />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Sidebar footer user summary */}
      <div className="border-t border-slate-100 p-3">
        <div className="flex items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-900">{displayName}</p>
            <p className="truncate text-[11px] text-slate-500">
              {user.role_nome || (user.is_superuser ? 'Administrador' : 'Operador')}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            title="Sair do sistema"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white hover:text-rose-600 hover:shadow-xs"
            aria-label="Sair"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F4F6F9] print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-64 print:pl-0">
        {/* Slim Contextual Top Bar */}
        <header className="no-print sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 lg:hidden"
              aria-label="Abrir menu"
            >
              <Menu className="h-4.5 w-4.5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 font-medium">{currentMeta.section}</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="truncate font-semibold text-slate-800">{currentMeta.title}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/atendimento"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              <Headset className="h-3.5 w-3.5 text-blue-700" /> Mesa
            </Link>
            <Link
              to="/painel"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              <Monitor className="h-3.5 w-3.5 text-slate-500" /> Painel TV
            </Link>
            <div className="h-5 w-px bg-slate-200 hidden sm:block" />
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
