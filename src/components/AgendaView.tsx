import { useMemo, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  FolderOpen,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { Lead, PrototypeStatus, ServiceLog } from '../types/crm';
import {
  formatDateBR,
  generateUuid,
  getMeetingRadarSummary,
  normalizeExternalUrl,
} from '../utils/crmLogic';

interface AgendaViewProps {
  leads: Lead[];
  teamMembers: [string, string];
  activeUser: string;
  onSelectLead: (lead: Lead) => void;
  onUpdateLead: (updated: Lead, toastLabel?: string) => void;
}

const PROTOTYPE_STATUS_META: Record<
  PrototypeStatus,
  { label: string; className: string; dotClass: string }
> = {
  pending: {
    label: 'Pendente (Criar Modelo)',
    className: 'border-red-500/40 bg-red-500/15 text-red-200',
    dotClass: 'bg-red-400',
  },
  in_progress: {
    label: 'Em Produção',
    className: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
    dotClass: 'bg-amber-400',
  },
  ready: {
    label: 'Modelo Pronto',
    className: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
    dotClass: 'bg-emerald-400',
  },
};

function formatNowBR(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  const h = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${d}/${m}/${y} ${h}:${min}`;
}

export function AgendaView({
  leads,
  teamMembers,
  activeUser,
  onSelectLead,
  onUpdateLead,
}: AgendaViewProps) {
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [protoFilter, setProtoFilter] = useState<string>('all');
  const [reschedulingLeadId, setReschedulingLeadId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleTime, setRescheduleTime] = useState<string>('');

  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      if (ownerFilter !== 'all' && lead.owner !== ownerFilter) return false;
      if (protoFilter !== 'all' && (lead.prototypeStatus || 'pending') !== protoFilter) {
        return false;
      }
      return true;
    });
  }, [leads, ownerFilter, protoFilter]);

  const summary = useMemo(() => getMeetingRadarSummary(filteredLeads), [filteredLeads]);

  const handleConcludeMeeting = (lead: Lead) => {
    const newLog: ServiceLog = {
      id: generateUuid(),
      timestamp: formatNowBR(),
      author: activeUser,
      contactType: 'Pessoal',
      targetStatus: 'Reunião / Proposta',
      content: 'Reunião concluída e apresentação do modelo realizada.',
    };
    onUpdateLead(
      {
        ...lead,
        status: 'Reunião / Proposta',
        nextFollowUp: '',
        meetingTime: '',
        serviceLogs: [newLog, ...(lead.serviceLogs || [])],
      },
      'Reunião concluída e registrada no histórico!'
    );
  };

  const handleNoShow = (lead: Lead) => {
    const newLog: ServiceLog = {
      id: generateUuid(),
      timestamp: formatNowBR(),
      author: activeUser,
      contactType: 'Pessoal',
      targetStatus: 'Perdido',
      content: 'No-Show: decisor não compareceu à reunião agendada.',
    };
    onUpdateLead(
      {
        ...lead,
        status: 'Perdido',
        nextFollowUp: '',
        meetingTime: '',
        serviceLogs: [newLog, ...(lead.serviceLogs || [])],
      },
      'No-Show registrado e lead movido para Perdido.'
    );
  };

  const handleStartReschedule = (lead: Lead) => {
    setReschedulingLeadId(lead.id);
    setRescheduleDate(lead.nextFollowUp || '');
    setRescheduleTime(lead.meetingTime || '14:00');
  };

  const handleConfirmReschedule = (lead: Lead) => {
    if (!rescheduleDate) return;
    const formattedDate = formatDateBR(rescheduleDate).slice(0, 5);
    const timePart = rescheduleTime ? ` às ${rescheduleTime}` : '';
    const newLog: ServiceLog = {
      id: generateUuid(),
      timestamp: formatNowBR(),
      author: activeUser,
      contactType: 'WhatsApp',
      targetStatus: 'Reunião / Proposta',
      scheduledBadge: `📅 Reunião reagendada para ${formattedDate}${timePart}`,
      content: `Reunião reagendada para ${formatDateBR(rescheduleDate)}${timePart}.`,
    };
    onUpdateLead(
      {
        ...lead,
        status: 'Reunião / Proposta',
        nextFollowUp: rescheduleDate,
        meetingTime: rescheduleTime,
        serviceLogs: [newLog, ...(lead.serviceLogs || [])],
      },
      'Reunião reagendada com sucesso!'
    );
    setReschedulingLeadId(null);
  };

  return (
    <section aria-label="Agenda de Reuniões" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold tracking-tight text-zinc-50 flex items-center gap-2">
            <Calendar className="h-5 w-5 text-[#F97316]" />
            <span>Agenda de Reuniões</span>
          </h1>
          <p className="text-xs text-zinc-400">
            Compromissos em ordem cronológica com status de produção do protótipo e ações rápidas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filtrar agenda por sócio"
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="rounded-md border border-zinc-800 bg-[#111114] px-3 py-1.5 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none cursor-pointer"
          >
            <option value="all">Todos os sócios</option>
            {Array.from(new Set([...teamMembers, ...leads.map((l) => l.owner).filter(Boolean)])).map(
              (member) => (
                <option key={member} value={member}>
                  {member}
                </option>
              )
            )}
          </select>

          <select
            aria-label="Filtrar agenda por status do modelo"
            value={protoFilter}
            onChange={(e) => setProtoFilter(e.target.value)}
            className="rounded-md border border-zinc-800 bg-[#111114] px-3 py-1.5 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none cursor-pointer"
          >
            <option value="all">Todos os status de modelo</option>
            <option value="pending">Pendente (Criar Modelo)</option>
            <option value="in_progress">Em Produção</option>
            <option value="ready">Modelo Pronto</option>
          </select>
        </div>
      </div>

      {summary.agendaGroups.length === 0 ? (
        <div className="rounded-xl border border-zinc-800 bg-[#111114] py-14 px-6 text-center">
          <Calendar className="h-8 w-8 text-zinc-600 mx-auto mb-3" />
          <p className="text-sm font-semibold text-zinc-200">
            Nenhuma reunião agendada para os filtros atuais.
          </p>
          <p className="text-xs text-zinc-400 mt-1">
            Agende uma reunião no dossiê de um lead ou durante o registro de Ligação / WhatsApp.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {summary.agendaGroups.map((group) => (
            <div
              key={group.bucket}
              className="rounded-xl border border-zinc-800 bg-[#111114] overflow-hidden"
            >
              <div
                className={`px-4 py-2.5 border-b border-zinc-800 flex items-center justify-between ${
                  group.bucket === 'overdue'
                    ? 'bg-red-950/20'
                    : group.bucket === 'today'
                      ? 'bg-orange-950/20'
                      : 'bg-[#09090B]/70'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      group.bucket === 'overdue'
                        ? 'bg-red-400'
                        : group.bucket === 'today'
                          ? 'bg-[#F97316]'
                          : group.bucket === 'tomorrow'
                            ? 'bg-amber-400'
                            : 'bg-sky-400'
                    }`}
                  />
                  <h2 className="font-display text-sm font-bold text-zinc-100">{group.label}</h2>
                </div>
                <span className="font-mono tabular-nums text-xs text-zinc-400">
                  {group.items.length} {group.items.length === 1 ? 'reunião' : 'reuniões'}
                </span>
              </div>

              <div className="divide-y divide-zinc-800">
                {group.items.map(({ lead, dateStr, timeStr }) => {
                  const protoStatus: PrototypeStatus = lead.prototypeStatus || 'pending';
                  const protoMeta = PROTOTYPE_STATUS_META[protoStatus];
                  const prototypeHref = normalizeExternalUrl(lead.prototypeUrl || '');
                  const meetingHref = normalizeExternalUrl(lead.meetingUrl || '');
                  const isRescheduling = reschedulingLeadId === lead.id;

                  return (
                    <div
                      key={lead.id}
                      data-testid={`agenda-row-${lead.id}`}
                      className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-zinc-900/40 transition-colors"
                    >
                      {/* Left: Horário + Empresa + Sócio + Status do Modelo */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0 flex-1">
                        <div className="shrink-0 w-36 rounded-lg border border-zinc-800 bg-[#09090B] px-3 py-2">
                          <div className="flex items-center gap-1.5 font-mono tabular-nums text-xs font-bold text-zinc-100">
                            <Clock className="h-3.5 w-3.5 text-[#F97316]" />
                            <span>{timeStr || 'Horário s/ def.'}</span>
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-zinc-400 mt-0.5">
                            {formatDateBR(dateStr)} · {lead.meetingFormat || 'Online / Meet'}
                          </div>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectLead(lead)}
                              className="font-display text-sm font-bold text-zinc-100 hover:text-[#F97316] transition-colors text-left truncate cursor-pointer"
                            >
                              {lead.companyName}
                            </button>
                            <span className="text-xs text-zinc-400">
                              · Resp.: <strong className="text-zinc-200">{lead.owner}</strong>
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            {lead.contactName && (
                              <span className="text-xs text-zinc-300">
                                Decisor: {lead.contactName}
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${protoMeta.className}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${protoMeta.dotClass}`} />
                              <span>{protoMeta.label}</span>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right: Links + Quick Actions (Concluir, Reagendar, No-Show) */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isRescheduling ? (
                          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-orange-500/40 bg-[#09090B] p-1.5">
                            <input
                              type="date"
                              aria-label="Nova data da reunião"
                              value={rescheduleDate}
                              onChange={(e) => setRescheduleDate(e.target.value)}
                              className="rounded border border-zinc-800 bg-[#111114] px-2 py-1 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none"
                            />
                            <input
                              type="time"
                              aria-label="Novo horário da reunião"
                              value={rescheduleTime}
                              onChange={(e) => setRescheduleTime(e.target.value)}
                              className="rounded border border-zinc-800 bg-[#111114] px-2 py-1 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleConfirmReschedule(lead)}
                              aria-label="Confirmar reagendamento"
                              className="inline-flex items-center gap-1 rounded bg-[#F97316] hover:bg-[#EA580C] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Confirmar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setReschedulingLeadId(null)}
                              aria-label="Cancelar reagendamento"
                              className="p-1 rounded text-zinc-400 hover:text-zinc-100 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onSelectLead(lead)}
                              className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-[#18181B] hover:bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-200 cursor-pointer"
                            >
                              <FolderOpen className="h-3.5 w-3.5 text-[#F97316]" />
                              <span>Dossiê</span>
                            </button>

                            {prototypeHref && (
                              <a
                                href={prototypeHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1.5 text-xs font-medium text-emerald-200"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>Modelo</span>
                              </a>
                            )}

                            {meetingHref && (
                              <a
                                href={meetingHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-md bg-[#F97316] hover:bg-[#EA580C] px-2.5 py-1.5 text-xs font-semibold text-white"
                              >
                                <Video className="h-3.5 w-3.5" />
                                <span>Call</span>
                              </a>
                            )}

                            <button
                              type="button"
                              onClick={() => handleConcludeMeeting(lead)}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Concluir Reunião</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleStartReschedule(lead)}
                              className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-[#09090B] hover:bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-200 cursor-pointer"
                            >
                              <CalendarClock className="h-3.5 w-3.5 text-amber-400" />
                              <span>Reagendar</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleNoShow(lead)}
                              className="inline-flex items-center gap-1 rounded-md border border-red-500/30 bg-red-500/10 hover:bg-red-500/20 px-2.5 py-1.5 text-xs font-medium text-red-300 cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>No-Show</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
