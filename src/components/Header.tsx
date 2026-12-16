import { useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Columns3,
  FileText,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  Table2,
  UserCheck,
} from 'lucide-react';
import type { SheetsSaveStatus } from '../hooks/useCrmStore';
import { AgencySettings, AppView } from '../types/crm';
import { getThemeToggleMeta, ThemeMode } from '../utils/themeLogic';

interface HeaderProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  settings: AgencySettings;
  theme: ThemeMode;
  onToggleTheme: () => void;
  isConnected: boolean;
  isSyncing: boolean;
  isSavingToSheets?: boolean;
  sheetsSaveStatus?: SheetsSaveStatus;
  isSoundMuted?: boolean;
  onToggleSoundMute?: () => void;
  onChangeActiveUser: (user: string) => void;
  onManualSync: () => void;
  onOpenNewProspect: () => void;
  onOpenSettings: () => void;
}

const NAV_ITEMS: { id: AppView; label: string; mobileLabel: string; icon: typeof Columns3 }[] = [
  { id: 'kanban', label: 'Kanban', mobileLabel: 'Kanban', icon: Columns3 },
  { id: 'agenda', label: 'Agenda de Contatos', mobileLabel: 'Agenda', icon: Calendar },
  { id: 'quotes', label: 'Orçamentos', mobileLabel: 'Orçamentos', icon: FileText },
  { id: 'dashboard', label: 'Dashboard', mobileLabel: 'Dashboard', icon: BarChart3 },
  { id: 'table', label: 'Tabela', mobileLabel: 'Tabela', icon: Table2 },
];

export function Header({
  activeView,
  onChangeView,
  settings,
  theme,
  onToggleTheme,
  isConnected,
  isSyncing,
  isSavingToSheets = false,
  sheetsSaveStatus = 'idle',
  isSoundMuted = false,
  onToggleSoundMute,
  onChangeActiveUser,
  onManualSync,
  onOpenNewProspect,
  onOpenSettings,
}: HeaderProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [settings.logoUrl]);

  const themeToggleMeta = getThemeToggleMeta(theme);

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-white/95 dark:bg-[#111114]/95 backdrop-blur-md border-b border-slate-200 dark:border-zinc-800 transition-colors duration-200">
      <div className="max-w-[1760px] mx-auto px-3 sm:px-5">
        <div className="h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
          {/* Left: Bora Brand Logo Lockup + Name */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="h-9 sm:h-10 px-2 py-1 rounded-lg bg-zinc-950 dark:bg-black border border-slate-800 dark:border-zinc-800 flex items-center justify-center shrink-0">
              {settings.logoUrl && !imgFailed ? (
                <img
                  src={settings.logoUrl}
                  alt={`Logo ${settings.companyName || 'Bora CRM'}`}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-7 sm:h-8 w-auto max-w-[116px] object-contain"
                />
              ) : (
                <span className="font-display font-extrabold text-sm tracking-tight text-white px-1">
                  bora<span className="text-[#F97316]">&gt;&gt;</span>
                </span>
              )}
            </div>
            <div className="hidden sm:block h-5 w-px bg-slate-200 dark:bg-zinc-800 shrink-0" aria-hidden="true" />
            <span className="font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 dark:text-zinc-50 whitespace-nowrap truncate max-w-[130px] sm:max-w-[190px]">
              {settings.companyName || 'Bora CRM'}
            </span>
          </div>

          {/* Center: Desktop View Switcher */}
          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-1 bg-slate-100 dark:bg-[#09090B] border border-slate-200 dark:border-zinc-800 p-1 rounded-lg transition-colors duration-200"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeView(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-1.5 px-2.5 2xl:px-3 py-1.5 text-xs 2xl:text-sm font-medium rounded-md whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-white dark:bg-[#18181B] text-slate-900 dark:text-white border border-slate-300/80 dark:border-zinc-700/80 shadow-xs font-semibold'
                      : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 border border-transparent'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 2xl:h-4 2xl:w-4 ${isActive ? 'text-[#F97316]' : ''}`} />
                  {item.id === 'agenda' ? (
                    <span>
                      Agenda<span className="hidden xl:inline"> de Contatos</span>
                    </span>
                  ) : (
                    <span>{item.label}</span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Active user, Sync status, Sound, Theme, Settings, + Novo Prospect */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Active User Selector */}
            <div className="hidden lg:flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] px-2.5 py-1.5 transition-colors duration-200">
              <UserCheck className="h-3.5 w-3.5 text-[#F97316] shrink-0" />
              <label htmlFor="active-user-select" className="text-xs font-medium text-slate-600 dark:text-zinc-300 whitespace-nowrap">
                Operador:
              </label>
              <select
                id="active-user-select"
                aria-label="Operador ativo"
                value={settings.activeUser}
                onChange={(e) => onChangeActiveUser(e.target.value)}
                className="text-xs font-semibold text-slate-900 dark:text-zinc-100 bg-transparent focus:outline-none cursor-pointer pr-1"
              >
                {settings.teamMembers.map((member) => (
                  <option key={member} value={member} className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-100">
                    {member}
                  </option>
                ))}
              </select>
            </div>

            {/* Sync status + refresh */}
            <div className="hidden sm:flex items-center gap-1.5">
              {(() => {
                const isSavingNow = isSavingToSheets || sheetsSaveStatus === 'saving';
                const isSavedNow = !isSavingNow && isConnected && sheetsSaveStatus === 'saved';
                const isErrorNow = !isSavingNow && isConnected && sheetsSaveStatus === 'error';
                return (
                  <span
                    data-testid="header-sheets-sync-status"
                    title={
                      isSavingNow
                        ? 'Sincronizando com planilha...'
                        : isSavedNow
                          ? 'Salvo e compartilhado com os sócios na planilha'
                          : isErrorNow
                            ? 'Erro ao sincronizar com a planilha'
                            : isConnected
                              ? 'Sincronização automática em tempo real ativada'
                              : 'Modo Local'
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium whitespace-nowrap transition-colors duration-200 ${
                      isSavingNow
                        ? 'border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-500/50 dark:bg-orange-950/30 dark:text-orange-200'
                        : isSavedNow
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/45 dark:bg-emerald-950/30 dark:text-emerald-200'
                          : isErrorNow
                            ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-500/45 dark:bg-red-950/30 dark:text-red-200'
                            : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-300'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSavingNow
                          ? 'bg-[#F97316] animate-pulse'
                          : isErrorNow
                            ? 'bg-red-500 dark:bg-red-400'
                            : isConnected
                              ? 'bg-emerald-500 dark:bg-emerald-400'
                              : 'bg-slate-400 dark:bg-zinc-500'
                      }`}
                    />
                    <span>
                      {isSavingNow
                        ? 'Sincronizando com planilha...'
                        : isSavedNow
                          ? '✓ Salvo e compartilhado'
                          : isErrorNow
                            ? 'Erro ao sincronizar'
                            : isConnected
                              ? (
                                <>
                                  <span className="hidden 2xl:inline">Planilha </span>Conectada
                                </>
                              )
                              : 'Modo Local'}
                    </span>
                  </span>
                );
              })()}
              {isConnected && (
                <button
                  type="button"
                  onClick={onManualSync}
                  disabled={isSyncing}
                  title="Sincronizar agora com Google Sheets"
                  aria-label="Sincronizar"
                  className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#18181B] text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 disabled:opacity-50 whitespace-nowrap transition-colors duration-200 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin text-[#F97316]' : 'text-slate-500 dark:text-zinc-400'}`} />
                  <span className="hidden 2xl:inline">Sincronizar</span>
                </button>
              )}
            </div>

            {/* Sound Alert Toggle */}
            {onToggleSoundMute && (
              <button
                type="button"
                data-testid="sound-toggle-btn"
                onClick={onToggleSoundMute}
                aria-pressed={!isSoundMuted}
                title={
                  isSoundMuted
                    ? 'Alertas sonoros silenciados — clique para ativar e testar o som'
                    : 'Som de lembretes ativo — clique para silenciar'
                }
                className={`hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-md border text-xs font-medium whitespace-nowrap transition-colors duration-200 cursor-pointer shrink-0 ${
                  isSoundMuted
                    ? 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 hover:border-slate-300 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:border-zinc-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:border-emerald-300 dark:border-emerald-500/35 dark:bg-emerald-950/25 dark:text-emerald-200 dark:hover:border-emerald-400/60'
                }`}
              >
                <span aria-hidden="true">{isSoundMuted ? '🔇' : '🔔'}</span>
                <span className="hidden 2xl:inline">
                  {isSoundMuted ? 'Mudo' : 'Som Ativo'}
                </span>
              </button>
            )}

            {/* Theme Switcher Button (Dark / Light) */}
            <button
              type="button"
              data-testid="theme-toggle-btn"
              onClick={onToggleTheme}
              title={themeToggleMeta.tooltip}
              aria-label={themeToggleMeta.ariaLabel}
              aria-pressed={theme === 'light'}
              className="hidden sm:inline-flex items-center justify-center h-9 w-9 rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#18181B] text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 transition-colors duration-200 cursor-pointer shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4 text-slate-700" aria-hidden="true" />
              )}
            </button>

            {/* Settings button */}
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Conectar Planilha e Configurações"
              title="Conectar Planilha & Configurações"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#18181B] text-sm font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Settings className="h-4 w-4 text-slate-500 dark:text-zinc-400" />
              <span className="hidden 2xl:inline">Planilha & Config</span>
            </button>

            {/* Primary CTA */}
            <button
              type="button"
              onClick={onOpenNewProspect}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 sm:px-4 rounded-md bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Novo Prospect</span>
              <span className="sm:hidden">Novo</span>
            </button>
          </div>
        </div>

        {/* Mobile compact second bar: View Switcher + Active User + Theme */}
        <div className="flex md:hidden items-center justify-between gap-1.5 py-1.5 border-t border-slate-200 dark:border-zinc-800">
          <nav aria-label="Navegação mobile" className="flex-1 min-w-0 flex items-center gap-0.5 bg-slate-100 dark:bg-[#09090B] border border-slate-200 dark:border-zinc-800 p-0.5 rounded-md overflow-x-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeView(item.id)}
                  className={`flex items-center gap-1 px-1.5 py-1 text-[11px] font-medium rounded whitespace-nowrap shrink-0 ${
                    isActive ? 'bg-white dark:bg-[#18181B] text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-zinc-400'
                  }`}
                >
                  <Icon className={`h-3 w-3 shrink-0 ${isActive ? 'text-[#F97316]' : ''}`} />
                  <span>{item.mobileLabel}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1 shrink-0">
            <select
              aria-label="Operador ativo"
              value={settings.activeUser}
              onChange={(e) => onChangeActiveUser(e.target.value)}
              className="text-[11px] font-medium text-slate-900 dark:text-zinc-100 bg-slate-50 dark:bg-[#09090B] border border-slate-200 dark:border-zinc-800 rounded px-1.5 py-1 max-w-[90px] truncate"
            >
              {settings.teamMembers.map((member) => (
                <option key={member} value={member} className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-100">
                  {member}
                </option>
              ))}
            </select>
            <button
              type="button"
              data-testid="mobile-theme-toggle-btn"
              onClick={onToggleTheme}
              title={themeToggleMeta.tooltip}
              aria-label={themeToggleMeta.ariaLabel}
              className="p-1.5 rounded border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#18181B] text-slate-700 dark:text-zinc-200 transition-colors duration-200 shrink-0 cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
              )}
            </button>
            {onToggleSoundMute && (
              <button
                type="button"
                onClick={onToggleSoundMute}
                aria-label={isSoundMuted ? 'Ativar som de alertas' : 'Silenciar som de alertas'}
                className={`p-1.5 rounded border text-xs shrink-0 ${
                  isSoundMuted
                    ? 'border-slate-200 bg-slate-50 text-slate-600 dark:border-zinc-800 dark:bg-[#09090B] dark:text-zinc-400'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/30 dark:text-emerald-200'
                }`}
              >
                <span aria-hidden="true">{isSoundMuted ? '🔇' : '🔔'}</span>
              </button>
            )}
            {isConnected && (
              <button
                type="button"
                onClick={onManualSync}
                disabled={isSyncing}
                aria-label="Sincronizar planilha"
                className="p-1.5 rounded border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#18181B] text-slate-700 dark:text-zinc-200 shrink-0"
              >
                <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin text-[#F97316]' : ''}`} />
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
