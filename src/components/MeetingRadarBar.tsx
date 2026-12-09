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
    textClass: 'text-red-300 border-red-500/30 bg-red-500/10',
  },
  in_progress: {
    label: '🟡 Em Produção',
    textClass: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
  },
  ready: {
    label: '🟢 Modelo Pronto',
    textClass: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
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
      className="mb-2 rounded-xl border border-zinc-800/90 bg-[#111113] px-3 py-1.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2"
    >
      {/* Left: Next Meeting + Prototype Status + Quick Dossiê */}
      <div className="min-w-0 flex-1 flex flex-wrap sm:flex-nowrap items-center gap-2">
        {next ? (
          <>
            <div className="min-w-0 flex items-center gap-2 text-xs sm:text-[13px] text-zinc-200 truncate">
              <span className="font-medium text-zinc-400 whitespace-nowrap shrink-0">
                📅 Próxima:{' '}
                <strong className="font-mono tabular-nums font-semibold text-white">
                  {nextDateLabel}
                  {next.timeStr ? ` ${next.timeStr}` : ''}
                </strong>
              </span>
              <span className="text-zinc-600 shrink-0" aria-hidden="true">
                •
              </span>
              <span
                title={nextSummarySuffix}
                className="font-medium text-zinc-100 truncate"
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
              className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-[#18181B] hover:border-zinc-500 hover:text-white px-2.5 py-1 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="h-3.5 w-3.5 text-zinc-400" />
              <span>Dossiê</span>
            </button>
          </>
        ) : (
          <div className="flex items-center gap-2.5 text-xs text-zinc-400">
            <span>📅 Nenhuma reunião agendada no momento</span>
            <button
              type="button"
              onClick={onOpenAgenda}
              className="text-xs font-medium text-zinc-200 hover:text-white underline underline-offset-2 cursor-pointer whitespace-nowrap"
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
              ? 'border-[#F97316] bg-[#F97316]/25 text-white ring-1 ring-[#F97316]/50'
              : callReturnDueCount > 0
                ? 'border-orange-500/60 bg-gradient-to-r from-red-950/60 to-orange-950/50 hover:border-orange-400 text-orange-100'
                : 'border-zinc-800 bg-[#18181B] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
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
              ? 'border-[#F97316] bg-[#F97316]/15 text-orange-100'
              : overdueCount > 0
                ? 'border-red-500/35 bg-red-950/25 hover:border-red-400/60 text-red-200'
                : 'border-zinc-800 bg-[#18181B] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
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
              ? 'border-[#F97316] bg-[#F97316]/15 text-orange-100'
              : pendingProtoCount > 0
                ? 'border-zinc-700 bg-[#18181B] hover:border-zinc-500 text-zinc-200'
                : 'border-zinc-800 bg-[#18181B] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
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
