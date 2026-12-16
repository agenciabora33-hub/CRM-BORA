import { useMemo } from 'react';
import { FolderOpen } from 'lucide-react';
import { Lead, PrototypeStatus } from '../types/crm';
import {
  formatDateBR,
  getCallReturnDueCount,
  getFollowUpAlerts,
  getMeetingRadarSummary,
} from '../utils/crmLogic';

interface MeetingRadarBarProps {
  leads: Lead[];
  overdueFilterActive: boolean;
  callReturnFilterActive: boolean;
  prototypeQueueActive: boolean;
  onToggleOverdueFilter: () => void;
  onToggleCallReturnFilter: () => void;
  onTogglePrototypeQueue: () => void;
  onSelectLead: (lead: Lead) => void;
  onOpenAgenda: () => void;
}

const PROTOTYPE_STATUS_META: Record<
  PrototypeStatus,
  { label: string; textClass: string }
> = {
  pending: {
    label: '🔴 Criar Modelo',
    textClass: 'text-red-700 border-red-200 bg-red-50 dark:text-red-300 dark:border-red-500/30 dark:bg-red-500/10',
  },
  in_progress: {
    label: '🟡 Em Produção',
    textClass: 'text-amber-800 border-amber-200 bg-amber-50 dark:text-amber-300 dark:border-amber-500/30 dark:bg-amber-500/10',
  },
  ready: {
    label: '🟢 Modelo Pronto',
    textClass: 'text-emerald-800 border-emerald-200 bg-emerald-50 dark:text-emerald-300 dark:border-emerald-500/30 dark:bg-emerald-500/10',
  },
};

export function MeetingRadarBar({
  leads,
  overdueFilterActive,
  callReturnFilterActive,
  prototypeQueueActive,
  onToggleOverdueFilter,
  onToggleCallReturnFilter,
  onTogglePrototypeQueue,
  onSelectLead,
  onOpenAgenda,
}: MeetingRadarBarProps) {
  const radar = useMemo(() => getMeetingRadarSummary(leads), [leads]);
  const followUpAlerts = useMemo(() => getFollowUpAlerts(leads), [leads]);
  const callReturnDueCount = useMemo(() => getCallReturnDueCount(leads), [leads]);
  const next = radar.nextMeeting;

  const overdueCount = followUpAlerts.overdue.length;
  const pendingProtoCount = radar.pendingPrototypeCount;
  const nextProtoStatus: PrototypeStatus = next?.lead.prototypeStatus || 'pending';
  const protoMeta = PROTOTYPE_STATUS_META[nextProtoStatus];

  const nextDateLabel = next
    ? next.bucket === 'today'
      ? 'Hoje'
      : next.bucket === 'tomorrow'
        ? 'Amanhã'
        : formatDateBR(next.dateStr).slice(0, 5)
    : '';

  const nextContact = next?.lead.contactName?.trim() || '';
  const nextCompany = next?.lead.companyName?.trim() || '';
  const nextSummarySuffix = next
    ? nextContact && !nextCompany.toLowerCase().includes(nextContact.toLowerCase())
      ? `${nextContact} | ${nextCompany}`
      : nextCompany || nextContact
    : '';

  return (
    <section
      aria-label="Radar Unificado de Reuniões e Produção"
      data-testid="meeting-radar-bar"
      className="mb-2 rounded-xl border border-slate-200 dark:border-zinc-800/90 bg-white dark:bg-[#111113] shadow-xs dark:shadow-none px-3 py-1.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2 transition-colors duration-200"
    >
      {/* Left: Next Meeting + Prototype Status + Quick Dossiê */}
      <div className="min-w-0 flex-1 flex flex-wrap sm:flex-nowrap items-center gap-2">
        {next ? (
          <>
            <div className="min-w-0 flex items-center gap-2 text-xs sm:text-[13px] text-slate-700 dark:text-zinc-200 truncate">
              <span className="font-medium text-slate-500 dark:text-zinc-400 whitespace-nowrap shrink-0">
                📅 Próxima:{' '}
                <strong className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                  {nextDateLabel}
                  {next.timeStr ? ` ${next.timeStr}` : ''}
                </strong>
              </span>
              <span className="text-slate-300 dark:text-zinc-600 shrink-0" aria-hidden="true">
                •
              </span>
              <span
                title={nextSummarySuffix}
                className="font-semibold text-slate-900 dark:text-zinc-100 truncate"
              >
                {nextSummarySuffix}
              </span>
            </div>

            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${protoMeta.textClass}`}
            >
              {protoMeta.label}
            </span>

            <button
              type="button"
              onClick={() => onSelectLead(next.lead)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#18181B] hover:border-slate-400 dark:hover:border-zinc-500 hover:text-slate-900 dark:hover:text-white px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400" />
              <span>Dossiê</span>
            </button>
          </>
        ) : (
          <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-zinc-400">
            <span>📅 Nenhuma reunião agendada no momento</span>
            <button
              type="button"
              onClick={onOpenAgenda}
              className="text-xs font-medium text-slate-800 dark:text-zinc-200 hover:text-[#F97316] dark:hover:text-white underline underline-offset-2 cursor-pointer whitespace-nowrap"
            >
              Abrir Agenda
            </button>
          </div>
        )}
      </div>

      {/* Right: Call Return Due Pill, Overdue Pill & Pending Prototypes Pill */}
      <div className="flex items-center gap-1.5 shrink-0 flex-wrap sm:flex-nowrap">
        <button
          type="button"
          onClick={onToggleCallReturnFilter}
          aria-pressed={callReturnFilterActive}
          data-testid="call-return-due-filter-pill"
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
            callReturnFilterActive
              ? 'border-[#F97316] bg-[#F97316] text-white dark:bg-[#F97316]/25 dark:text-white ring-1 ring-[#F97316]/50'
              : callReturnDueCount > 0
                ? 'border-orange-300 bg-orange-50 text-orange-800 hover:border-orange-400 dark:border-orange-500/60 dark:bg-gradient-to-r dark:from-red-950/60 dark:to-orange-950/50 dark:hover:border-orange-400 dark:text-orange-100'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-zinc-800 dark:bg-[#18181B] dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-200'
          }`}
        >
          <span aria-hidden="true">📞</span>
          <span className="font-mono tabular-nums">{callReturnDueCount}</span>
          <span>Retornos Hoje/Atrasados</span>
        </button>

        <button
          type="button"
          onClick={onToggleOverdueFilter}
          aria-pressed={overdueFilterActive}
          data-testid="overdue-filter-pill"
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            overdueFilterActive
              ? 'border-[#F97316] bg-[#F97316] text-white dark:bg-[#F97316]/15 dark:text-orange-100'
              : overdueCount > 0
                ? 'border-red-200 bg-red-50 text-red-700 hover:border-red-300 dark:border-red-500/35 dark:bg-red-950/25 dark:hover:border-red-400/60 dark:text-red-200'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-zinc-800 dark:bg-[#18181B] dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-200'
          }`}
        >
          <span aria-hidden="true">⚠️</span>
          <span className="font-mono tabular-nums">{overdueCount}</span>
          <span>{overdueCount === 1 ? 'Atrasado' : 'Atrasados'}</span>
        </button>

        <button
          type="button"
          onClick={onTogglePrototypeQueue}
          aria-pressed={prototypeQueueActive}
          data-testid="prototype-queue-filter-btn"
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
            prototypeQueueActive
              ? 'border-[#F97316] bg-[#F97316] text-white dark:bg-[#F97316]/15 dark:text-orange-100'
              : pendingProtoCount > 0
                ? 'border-slate-300 bg-slate-50 hover:border-slate-400 text-slate-800 dark:border-zinc-700 dark:bg-[#18181B] dark:hover:border-zinc-500 dark:text-zinc-200'
                : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-zinc-800 dark:bg-[#18181B] dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-200'
          }`}
        >
          <span aria-hidden="true">🛠️</span>
          <span className="font-mono tabular-nums">{pendingProtoCount}</span>
          <span>{pendingProtoCount === 1 ? 'Modelo Pendente' : 'Modelos Pendentes'}</span>
        </button>
      </div>
    </section>
  );
}
