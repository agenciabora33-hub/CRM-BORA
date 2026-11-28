import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FolderOpen,
  Layers,
  Video,
} from 'lucide-react';
import { Lead, PrototypeStatus } from '../types/crm';
import {
  formatDateBR,
  getMeetingRadarSummary,
  normalizeExternalUrl,
} from '../utils/crmLogic';

interface MeetingRadarBarProps {
  leads: Lead[];
  prototypeQueueActive: boolean;
  onTogglePrototypeQueue: () => void;
  onSelectLead: (lead: Lead) => void;
  onOpenAgenda: () => void;
}

const PROTOTYPE_BADGE_MAP: Record<
  PrototypeStatus,
  { label: string; dotClass: string; badgeClass: string }
> = {
  pending: {
    label: 'Pendente (Criar Modelo)',
    dotClass: 'bg-red-400',
    badgeClass: 'border-red-500/35 bg-red-500/15 text-red-200',
  },
  in_progress: {
    label: 'Em Produção',
    dotClass: 'bg-amber-400',
    badgeClass: 'border-amber-500/35 bg-amber-500/15 text-amber-200',
  },
  ready: {
    label: 'Modelo Pronto',
    dotClass: 'bg-emerald-400',
    badgeClass: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200',
  },
};

export function MeetingRadarBar({
  leads,
  prototypeQueueActive,
  onTogglePrototypeQueue,
  onSelectLead,
  onOpenAgenda,
}: MeetingRadarBarProps) {
  const radar = useMemo(() => getMeetingRadarSummary(leads), [leads]);
  const next = radar.nextMeeting;

  const nextMeetingUrl = next ? normalizeExternalUrl(next.lead.meetingUrl || '') : null;
  const nextPrototypeUrl = next ? normalizeExternalUrl(next.lead.prototypeUrl || '') : null;
  const nextProtoStatus: PrototypeStatus = next?.lead.prototypeStatus || 'pending';
  const protoBadge = PROTOTYPE_BADGE_MAP[nextProtoStatus];

  return (
    <section
      aria-label="Radar de Reuniões e Produção"
      data-testid="meeting-radar-bar"
      className="mb-3 grid grid-cols-1 xl:grid-cols-12 gap-3"
    >
      {/* Left/Primary Card: Próxima Reunião */}
      <div className="xl:col-span-8 rounded-xl border border-orange-500/35 bg-[#111114] px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        {next ? (
          <>
            <div className="min-w-0 flex-1 flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F97316]">
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  <span>Próxima Reunião</span>
                </span>
                <span className="text-zinc-700" aria-hidden="true">
                  ·
                </span>
                <span className="font-mono tabular-nums text-xs font-bold text-zinc-100">
                  {next.bucket === 'today'
                    ? 'Hoje'
                    : next.bucket === 'tomorrow'
                      ? 'Amanhã'
                      : next.bucket === 'overdue'
                        ? `Atrasada (${formatDateBR(next.dateStr)})`
                        : formatDateBR(next.dateStr)}
                  {next.timeStr ? ` às ${next.timeStr}` : ''}
                </span>
                {next.lead.meetingFormat && (
                  <span className="text-[11px] text-zinc-400">
                    · {next.lead.meetingFormat}
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${protoBadge.badgeClass}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${protoBadge.dotClass}`} />
                  <span>{protoBadge.label}</span>
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span className="font-display text-sm sm:text-base font-bold text-zinc-50 truncate max-w-[320px]">
                  {next.lead.companyName}
                </span>
                {next.lead.contactName && (
                  <span className="text-xs text-zinc-300 truncate">
                    Decisor: <strong className="font-semibold text-zinc-100">{next.lead.contactName}</strong>
                  </span>
                )}
                {next.lead.websiteOrSocial && (
                  <span className="text-xs text-zinc-400 truncate max-w-[280px]">
                    · {next.lead.websiteOrSocial}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onSelectLead(next.lead)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#18181B] hover:bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#F97316]" />
                <span>Abrir Dossiê do Lead</span>
              </button>

              {nextPrototypeUrl ? (
                <a
                  href={nextPrototypeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Abrir Modelo</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectLead(next.lead)}
                  title="Cole o link do protótipo no dossiê do lead"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#09090B] hover:border-zinc-700 px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Sem Link do Modelo</span>
                </button>
              )}

              {nextMeetingUrl ? (
                <a
                  href={nextMeetingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <Video className="h-3.5 w-3.5" />
                  <span>Entrar na Call</span>
                </a>
              ) : null}
            </div>
          </>
        ) : (
          <div className="flex items-center justify-between w-full gap-3">
            <div className="flex items-center gap-2.5">
              <Calendar className="h-4 w-4 text-zinc-500 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-zinc-200">
                  Nenhuma reunião marcada no radar
                </p>
                <p className="text-[11px] text-zinc-400">
                  Ao registrar uma Ligação ou WhatsApp, marque "Agendar Reunião nesta interação" para acompanhar aqui.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenAgenda}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#18181B] hover:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 whitespace-nowrap cursor-pointer"
            >
              <span>Ver Agenda</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Right Card: Contador/Filtro Fila de Produção de Modelos + Atalho Agenda */}
      <div className="xl:col-span-4 rounded-xl border border-zinc-800 bg-[#111114] px-3.5 py-3 flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onTogglePrototypeQueue}
          data-testid="prototype-queue-filter-btn"
          aria-pressed={prototypeQueueActive}
          className={`flex-1 min-w-0 text-left rounded-lg border px-3 py-2 transition-colors cursor-pointer flex items-center gap-2.5 ${
            prototypeQueueActive
              ? 'border-[#F97316] bg-orange-500/15 text-orange-100'
              : radar.pendingPrototypeCount > 0
                ? 'border-amber-500/35 bg-amber-950/20 hover:bg-amber-950/35 text-amber-100'
                : 'border-emerald-500/30 bg-emerald-950/15 hover:bg-emerald-950/25 text-emerald-100'
          }`}
        >
          {radar.pendingPrototypeCount > 0 ? (
            <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold truncate">
              {radar.pendingPrototypeCount > 0
                ? `${radar.pendingPrototypeCount} ${
                    radar.pendingPrototypeCount === 1
                      ? 'Modelo para produzir antes da reunião'
                      : 'Modelos para produzir antes das reuniões'
                  }`
                : 'Todos os modelos das reuniões prontos'}
            </p>
            <p className="text-[11px] text-zinc-400 truncate">
              {prototypeQueueActive
                ? 'Filtro ativo no funil · Clique para limpar'
                : 'Clique para filtrar a fila de produção'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenAgenda}
          className="shrink-0 inline-flex flex-col items-center justify-center rounded-lg border border-zinc-800 bg-[#18181B] hover:border-orange-500/40 hover:bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer"
          title="Abrir Agenda de Reuniões da Semana"
        >
          <div className="flex items-center gap-1 text-[#F97316]">
            <Clock className="h-3.5 w-3.5" />
            <span className="font-mono tabular-nums">{radar.scheduledMeetings.length}</span>
          </div>
          <span className="text-[10px] text-zinc-400 whitespace-nowrap">Agenda</span>
        </button>
      </div>
    </section>
  );
}
