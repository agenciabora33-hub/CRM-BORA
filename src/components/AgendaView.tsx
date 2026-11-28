import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  FolderOpen,
  Link2,
  MessageCircle,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { Lead, LeadStatus, MeetingFormat, PrototypeStatus, ServiceLog } from '../types/crm';
import {
  AgendaQuickFilter,
  MEETING_TIME_SHORTCUTS,
  buildMeetingReminderWhatsAppUrl,
  buildSmartAgendaGroups,
  buildWhatsAppUrl,
  filterAgendaItems,
  formatAgendaDayBadge,
  formatDateBR,
  generateUuid,
  getAgendaDiagnosticSummary,
  getAgendaQuickCounts,
  getMeetingRadarSummary,
  getNextPrototypeStatus,
  getOwnerInitial,
  normalizeExternalUrl,
} from '../utils/crmLogic';

interface AgendaViewProps {
  leads: Lead[];
  teamMembers: [string, string];
  activeUser: string;
  onSelectLead: (lead: Lead) => void;
  onUpdateLead: (updated: Lead, toastLabel?: string) => void;
}

const PROTOTYPE_BADGE_META: Record<
  PrototypeStatus,
  { label: string; toastLabel: string; className: string }
> = {
  pending: {
    label: '🔴 Pendente',
    toastLabel: 'Status do modelo alterado para Pendente.',
    className:
      'border-red-500/35 bg-red-500/10 hover:bg-red-500/20 text-red-200',
  },
  in_progress: {
    label: '🟡 Em Produção',
    toastLabel: 'Status do modelo alterado para Em Produção.',
    className:
      'border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200',
  },
  ready: {
    label: '🟢 Modelo Pronto',
    toastLabel: 'Modelo marcado como Pronto para apresentar!',
    className:
      'border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200',
  },
};

function formatMeetingFormatChip(format?: MeetingFormat): { icon: string; label: string } {
  if (format === 'WhatsApp Vídeo') return { icon: '📱', label: 'WhatsApp' };
  if (format === 'Presencial') return { icon: '📍', label: 'Presencial' };
  return { icon: '🎥', label: 'Meet' };
}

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
  const [quickFilter, setQuickFilter] = useState<AgendaQuickFilter>('all');
  const [search, setSearch] = useState<string>('');

  // Inline editors
  const [editingTimeLeadId, setEditingTimeLeadId] = useState<string | null>(null);
  const [inlineTimeValue, setInlineTimeValue] = useState<string>('14:00');

  const [editingProtoLinkLeadId, setEditingProtoLinkLeadId] = useState<string | null>(null);
  const [inlineProtoLink, setInlineProtoLink] = useState<string>('');

  const [reschedulingLeadId, setReschedulingLeadId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleTime, setRescheduleTime] = useState<string>('');

  const [openMenuLeadId, setOpenMenuLeadId] = useState<string | null>(null);
  const [cancellingLead, setCancellingLead] = useState<Lead | null>(null);
  const [cancelAgendaReason, setCancelAgendaReason] = useState('Cliente desmarcou');
  const [cancelAgendaTargetStatus, setCancelAgendaTargetStatus] = useState<LeadStatus>('Interesse / Conversa');
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuLeadId) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuLeadId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenuLeadId(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuLeadId]);

  const ownerFilteredLeads = useMemo(() => {
    if (ownerFilter === 'all') return leads;
    return leads.filter((lead) => lead.owner === ownerFilter);
  }, [leads, ownerFilter]);

  const baseRadar = useMemo(
    () => getMeetingRadarSummary(ownerFilteredLeads),
    [ownerFilteredLeads]
  );

  const quickCounts = useMemo(
    () => getAgendaQuickCounts(baseRadar.scheduledMeetings),
    [baseRadar.scheduledMeetings]
  );

  const filteredItems = useMemo(
    () =>
      filterAgendaItems(baseRadar.scheduledMeetings, {
        quickFilter,
        search,
        prototypeStatus: protoFilter,
      }),
    [baseRadar.scheduledMeetings, quickFilter, search, protoFilter]
  );

  const smartGroups = useMemo(
    () => buildSmartAgendaGroups(filteredItems),
    [filteredItems]
  );

  const availableOwners = useMemo(
    () => Array.from(new Set([...teamMembers, ...leads.map((l) => l.owner).filter(Boolean)])),
    [leads, teamMembers]
  );

  const handleCyclePrototypeStatus = (lead: Lead) => {
    const nextStatus = getNextPrototypeStatus(lead.prototypeStatus);
    onUpdateLead(
      { ...lead, prototypeStatus: nextStatus },
      PROTOTYPE_BADGE_META[nextStatus].toastLabel
    );
  };

  const handleSaveInlineTime = (lead: Lead, timeValue: string) => {
    const cleaned = timeValue.trim();
    if (!cleaned) return;
    onUpdateLead(
      { ...lead, meetingTime: cleaned },
      `Horário definido para ${cleaned}!`
    );
    setEditingTimeLeadId(null);
  };

  const handleSaveInlineProtoLink = (lead: Lead) => {
    const cleaned = inlineProtoLink.trim();
    onUpdateLead(
      {
        ...lead,
        prototypeUrl: cleaned,
        prototypeStatus: cleaned && (lead.prototypeStatus || 'pending') === 'pending'
          ? 'ready'
          : lead.prototypeStatus || 'pending',
      },
      cleaned ? 'Link do modelo salvo!' : 'Link do modelo removido.'
    );
    setEditingProtoLinkLeadId(null);
  };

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
    setOpenMenuLeadId(null);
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
    setOpenMenuLeadId(null);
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
    <section aria-label="Agenda de Reuniões" className="flex flex-col gap-4">
      {/* 1. Cabeçalho Inteligente com Resumo, Busca Rápida e Pílulas de 1 Clique */}
      <header className="rounded-xl border border-zinc-800 bg-[#111113] p-3.5 sm:p-4 flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white flex items-center gap-2">
              <Calendar className="h-5 w-5 text-[#F97316] shrink-0" />
              <span>Agenda de Reuniões</span>
              <span className="font-mono tabular-nums text-xs font-normal text-zinc-400">
                ({filteredItems.length})
              </span>
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Prepare o protótipo, confirme no WhatsApp e acompanhe suas calls por prioridade temporal.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
            <div className="relative w-full sm:w-56">
              <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar empresa ou decisor..."
                aria-label="Buscar reunião por empresa ou decisor"
                className="w-full rounded-md border border-zinc-800 bg-[#09090B] pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#F97316] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2">
              <select
                aria-label="Filtrar agenda por sócio"
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                className="rounded-md border border-zinc-800 bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-[#F97316] focus:outline-none cursor-pointer"
              >
                <option value="all">Sócios ({leads.length})</option>
                {availableOwners.map((member) => (
                  <option key={member} value={member}>
                    {member}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filtrar agenda por status do modelo"
                value={protoFilter}
                onChange={(e) => setProtoFilter(e.target.value)}
                className="rounded-md border border-zinc-800 bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-[#F97316] focus:outline-none cursor-pointer"
              >
                <option value="all">Status do Modelo</option>
                <option value="pending">🔴 Pendente</option>
                <option value="in_progress">🟡 Em Produção</option>
                <option value="ready">🟢 Modelo Pronto</option>
              </select>
            </div>
          </div>
        </div>

        {/* Pílulas de Filtro Rápido (1 Clique) */}
        <div
          role="tablist"
          aria-label="Filtros rápidos da agenda"
          className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-800/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={quickFilter === 'all'}
            data-testid="agenda-pill-all"
            onClick={() => setQuickFilter('all')}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              quickFilter === 'all'
                ? 'border-[#F97316] bg-[#F97316]/15 text-orange-100'
                : 'border-zinc-800 bg-[#18181B] text-zinc-300 hover:border-zinc-600'
            }`}
          >
            <span>Todas</span>
            <span className="font-mono tabular-nums text-[11px] opacity-85">
              ({quickCounts.all})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={quickFilter === 'overdue'}
            data-testid="agenda-pill-overdue"
            onClick={() => setQuickFilter('overdue')}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              quickFilter === 'overdue'
                ? 'border-red-500 bg-red-500/20 text-red-100'
                : quickCounts.overdue > 0
                  ? 'border-red-500/35 bg-red-950/25 text-red-200 hover:border-red-400/60'
                  : 'border-zinc-800 bg-[#18181B] text-zinc-400 hover:border-zinc-700'
            }`}
          >
            <span aria-hidden="true">⚠️</span>
            <span>Em Atraso</span>
            <span className="font-mono tabular-nums text-[11px] opacity-90">
              ({quickCounts.overdue})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={quickFilter === 'today_tomorrow'}
            data-testid="agenda-pill-today-tomorrow"
            onClick={() => setQuickFilter('today_tomorrow')}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              quickFilter === 'today_tomorrow'
                ? 'border-[#F97316] bg-[#F97316]/15 text-orange-100'
                : 'border-zinc-800 bg-[#18181B] text-zinc-300 hover:border-zinc-600'
            }`}
          >
            <span aria-hidden="true">📅</span>
            <span>Hoje & Amanhã</span>
            <span className="font-mono tabular-nums text-[11px] opacity-85">
              ({quickCounts.todayTomorrow})
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={quickFilter === 'missing_model'}
            data-testid="agenda-pill-missing-model"
            onClick={() => setQuickFilter('missing_model')}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              quickFilter === 'missing_model'
                ? 'border-[#F97316] bg-[#F97316]/15 text-orange-100'
                : quickCounts.missingModel > 0
                  ? 'border-amber-500/30 bg-amber-950/15 text-amber-200 hover:border-amber-400/50'
                  : 'border-zinc-800 bg-[#18181B] text-zinc-400 hover:border-zinc-700'
            }`}
          >
            <span aria-hidden="true">🛠️</span>
            <span>Falta Criar Modelo</span>
            <span className="font-mono tabular-nums text-[11px] opacity-90">
              ({quickCounts.missingModel})
            </span>
          </button>

          {(quickFilter !== 'all' || protoFilter !== 'all' || ownerFilter !== 'all' || search.trim() !== '') && (
            <button
              type="button"
              onClick={() => {
                setQuickFilter('all');
                setProtoFilter('all');
                setOwnerFilter('all');
                setSearch('');
              }}
              className="ml-auto inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>
      </header>

      {/* 5. Agrupamento Temporal Inteligente */}
      {smartGroups.length === 0 ? (
        <div className="rounded-xl border border-zinc-800 bg-[#111113] py-14 px-6 text-center">
          <Calendar className="h-8 w-8 text-zinc-600 mx-auto mb-3" />
          <p className="text-sm font-semibold text-zinc-200">
            Nenhuma reunião encontrada para os filtros selecionados.
          </p>
          <p className="text-xs text-zinc-400 mt-1">
            Ajuste os filtros acima ou agende uma nova reunião no dossiê de um lead.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {smartGroups.map((group) => {
            const isOverdueGroup = group.key === 'overdue';
            const isTodayGroup = group.key === 'today';

            return (
              <section
                key={group.key}
                data-testid={`agenda-group-${group.key}`}
                aria-label={group.label}
                className={`rounded-xl border bg-[#111113] overflow-visible ${
                  isOverdueGroup
                    ? 'border-zinc-800 border-l-2 border-l-red-500/75'
                    : isTodayGroup
                      ? 'border-orange-500/40'
                      : 'border-zinc-800'
                }`}
              >
                <div
                  className={`px-4 py-2.5 border-b border-zinc-800/90 rounded-t-xl flex items-center justify-between ${
                    isOverdueGroup
                      ? 'bg-red-950/20'
                      : isTodayGroup
                        ? 'bg-orange-950/20'
                        : 'bg-[#09090B]/60'
                  }`}
                >
                  <h2 className="font-display text-sm font-bold text-white tracking-tight">
                    {group.label}
                  </h2>
                  <span className="font-mono tabular-nums text-xs text-zinc-400">
                    {group.items.length} {group.items.length === 1 ? 'reunião' : 'reuniões'}
                  </span>
                </div>

                <div className="p-2.5 sm:p-3 flex flex-col gap-2.5">
                  {group.items.map(({ lead, bucket, dateStr, timeStr }) => {
                    const protoStatus: PrototypeStatus = lead.prototypeStatus || 'pending';
                    const protoMeta = PROTOTYPE_BADGE_META[protoStatus];
                    const prototypeHref = normalizeExternalUrl(lead.prototypeUrl || '');
                    const meetingHref = normalizeExternalUrl(lead.meetingUrl || '');
                    const whatsappHref =
                      buildMeetingReminderWhatsAppUrl(lead) || buildWhatsAppUrl(lead.phone);
                    const dayBadge = formatAgendaDayBadge(dateStr, bucket);
                    const formatChip = formatMeetingFormatChip(lead.meetingFormat);
                    const diagnosticSummary = getAgendaDiagnosticSummary(lead);

                    const isEditingTime = editingTimeLeadId === lead.id;
                    const isEditingProtoLink = editingProtoLinkLeadId === lead.id;
                    const isRescheduling = reschedulingLeadId === lead.id;
                    const isMenuOpen = openMenuLeadId === lead.id;

                    return (
                      <article
                        key={lead.id}
                        data-testid={`agenda-row-${lead.id}`}
                        className="rounded-xl border border-[#27272A] bg-[#18181B] hover:border-zinc-600 p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors"
                      >
                        {/* Left + Center Wrapper */}
                        <div className="flex flex-col sm:flex-row sm:items-stretch gap-3.5 min-w-0 flex-1">
                          {/* 2. Bloco de Calendário Moderno (130px fixo em sm+) */}
                          <div className="w-full sm:w-[130px] shrink-0 rounded-lg border border-zinc-800 bg-[#09090B] px-3 py-2.5 flex sm:flex-col items-center sm:items-start justify-between sm:justify-center gap-1.5">
                            <span
                              className={`text-[11px] font-bold uppercase tracking-wider leading-none ${
                                dayBadge.tone === 'today' || dayBadge.tone === 'tomorrow'
                                  ? 'text-[#F97316]'
                                  : dayBadge.tone === 'overdue'
                                    ? 'text-red-400'
                                    : 'text-zinc-300'
                              }`}
                            >
                              {dayBadge.label}
                            </span>

                            {isEditingTime ? (
                              <div className="flex flex-col gap-1.5 w-full mt-0.5">
                                <input
                                  type="time"
                                  aria-label={`Definir horário para ${lead.companyName}`}
                                  value={inlineTimeValue}
                                  onChange={(e) => setInlineTimeValue(e.target.value)}
                                  className="w-full rounded border border-zinc-700 bg-[#18181B] px-1.5 py-1 text-xs font-mono text-white focus:border-[#F97316] focus:outline-none"
                                />
                                <div className="flex flex-wrap gap-1">
                                  {MEETING_TIME_SHORTCUTS.slice(0, 4).map((slot) => (
                                    <button
                                      key={slot}
                                      type="button"
                                      onClick={() => handleSaveInlineTime(lead, slot)}
                                      className="px-1.5 py-0.5 rounded border border-zinc-700 bg-[#18181B] hover:border-[#F97316] text-[10px] font-mono text-zinc-200 cursor-pointer"
                                    >
                                      {slot}
                                    </button>
                                  ))}
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveInlineTime(lead, inlineTimeValue)}
                                    className="flex-1 rounded bg-[#F97316] hover:bg-[#EA580C] px-1.5 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                                  >
                                    Salvar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingTimeLeadId(null)}
                                    aria-label="Cancelar edição de horário"
                                    className="p-0.5 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            ) : timeStr ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTimeLeadId(lead.id);
                                  setInlineTimeValue(timeStr);
                                }}
                                title="Clique para alterar o horário"
                                className="group/time inline-flex items-baseline gap-1 font-mono tabular-nums text-lg font-bold text-white leading-tight hover:text-[#F97316] transition-colors cursor-pointer"
                              >
                                <span>{timeStr}</span>
                                <Pencil className="h-2.5 w-2.5 opacity-0 group-hover/time:opacity-70 transition-opacity" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                data-testid={`agenda-set-time-${lead.id}`}
                                onClick={() => {
                                  setEditingTimeLeadId(lead.id);
                                  setInlineTimeValue('14:00');
                                }}
                                className="inline-flex items-center gap-1 rounded-full border border-dashed border-zinc-700 bg-[#18181B] hover:border-[#F97316] hover:text-orange-200 px-2 py-0.5 text-[11px] font-medium text-zinc-300 transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <Plus className="h-3 w-3" />
                                <span>Definir hora</span>
                              </button>
                            )}

                            <span className="text-[11px] text-zinc-400 flex items-center gap-1 whitespace-nowrap">
                              <span aria-hidden="true">{formatChip.icon}</span>
                              <span>{formatChip.label}</span>
                            </span>
                          </div>

                          {/* 3. Card Central Rico em Contexto (3 Linhas Limpas) */}
                          <div className="min-w-0 flex-1 flex flex-col justify-center gap-2">
                            {/* Linha 1: Empresa + Nicho + Sócio */}
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <button
                                type="button"
                                onClick={() => onSelectLead(lead)}
                                className="font-display text-base font-semibold text-white hover:text-[#F97316] transition-colors text-left truncate max-w-full cursor-pointer"
                              >
                                {lead.companyName}
                              </button>

                              <span className="inline-flex items-center rounded border border-zinc-700/80 bg-[#111113] px-2 py-0.5 text-[11px] font-medium text-zinc-300 whitespace-nowrap">
                                {lead.niche || 'Outro'}
                              </span>

                              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-300 whitespace-nowrap">
                                <span className="h-4 w-4 rounded-full bg-zinc-800 border border-zinc-700 text-[10px] font-semibold text-zinc-200 inline-flex items-center justify-center">
                                  {getOwnerInitial(lead.owner)}
                                </span>
                                <span>{lead.owner}</span>
                              </span>
                            </div>

                            {/* Linha 2: Decisor + Resumo do Diagnóstico */}
                            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400 min-w-0">
                              <span className="text-zinc-200 font-medium whitespace-nowrap">
                                👤 Decisor: {lead.contactName?.trim() || 'Não informado'}
                              </span>
                              <span className="hidden sm:inline text-zinc-600" aria-hidden="true">
                                •
                              </span>
                              <span className="text-zinc-400 truncate max-w-full" title={diagnosticSummary}>
                                🎯 Dor: {diagnosticSummary}
                              </span>
                            </div>

                            {/* Linha 3: Esteira do Modelo (Status clicável + Link do Protótipo) */}
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                data-testid={`agenda-proto-toggle-${lead.id}`}
                                onClick={() => handleCyclePrototypeStatus(lead)}
                                title="Clique para alternar o status do modelo"
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${protoMeta.className}`}
                              >
                                <span>{protoMeta.label}</span>
                              </button>

                              {isEditingProtoLink ? (
                                <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-[220px] max-w-md">
                                  <input
                                    type="url"
                                    value={inlineProtoLink}
                                    onChange={(e) => setInlineProtoLink(e.target.value)}
                                    placeholder="https://projeto.vercel.app"
                                    aria-label={`URL do modelo para ${lead.companyName}`}
                                    className="flex-1 min-w-[160px] rounded-md border border-zinc-700 bg-[#09090B] px-2.5 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#F97316] focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveInlineProtoLink(lead)}
                                    className="rounded-md bg-[#F97316] hover:bg-[#EA580C] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                                  >
                                    Salvar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingProtoLinkLeadId(null)}
                                    aria-label="Cancelar link do modelo"
                                    className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ) : prototypeHref ? (
                                <div className="inline-flex items-center gap-1">
                                  <a
                                    href={prototypeHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-2.5 py-1 text-[11px] font-semibold text-sky-200 transition-colors whitespace-nowrap"
                                  >
                                    <Link2 className="h-3 w-3" />
                                    <span>Abrir Modelo Prontinho</span>
                                  </a>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingProtoLinkLeadId(lead.id);
                                      setInlineProtoLink(lead.prototypeUrl || '');
                                    }}
                                    title="Editar link do modelo"
                                    aria-label={`Editar link do modelo de ${lead.companyName}`}
                                    className="p-1 rounded border border-zinc-800 bg-[#111113] text-zinc-400 hover:text-zinc-100 hover:border-zinc-600 cursor-pointer"
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  data-testid={`agenda-add-proto-link-${lead.id}`}
                                  onClick={() => {
                                    setEditingProtoLinkLeadId(lead.id);
                                    setInlineProtoLink('');
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md border border-dashed border-zinc-700 bg-[#111113] hover:border-zinc-500 hover:text-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-400 transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <Plus className="h-3 w-3" />
                                  <span>Colar Link do Modelo</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* 4. Hierarquia nos Botões de Ação (Direita / Abaixo no mobile) */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-zinc-800/80 lg:justify-end">
                          {isRescheduling ? (
                            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-orange-500/40 bg-[#09090B] p-1.5">
                              <input
                                type="date"
                                aria-label="Nova data da reunião"
                                value={rescheduleDate}
                                onChange={(e) => setRescheduleDate(e.target.value)}
                                className="rounded border border-zinc-800 bg-[#111113] px-2 py-1 text-xs text-zinc-100 focus:border-[#F97316] focus:outline-none"
                              />
                              <input
                                type="time"
                                aria-label="Novo horário da reunião"
                                value={rescheduleTime}
                                onChange={(e) => setRescheduleTime(e.target.value)}
                                className="rounded border border-zinc-800 bg-[#111113] px-2 py-1 text-xs text-zinc-100 focus:border-[#F97316] focus:outline-none"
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
                                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-[#111113] hover:border-zinc-500 hover:text-white px-3 py-1.5 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <FolderOpen className="h-3.5 w-3.5 text-zinc-400" />
                                <span>Dossiê</span>
                              </button>

                              {whatsappHref && (
                                <a
                                  href={whatsappHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-600/20 hover:bg-emerald-600/30 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-colors whitespace-nowrap"
                                >
                                  <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                                  <span>WhatsApp</span>
                                </a>
                              )}

                              {meetingHref && (
                                <a
                                  href={meetingHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] px-3 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                                >
                                  <Video className="h-3.5 w-3.5" />
                                  <span>Entrar na Call</span>
                                </a>
                              )}

                              <button
                                type="button"
                                onClick={() => handleConcludeMeeting(lead)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1.5 text-xs font-medium text-emerald-200 transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                <span>Concluir</span>
                              </button>

                              {/* Menu Agrupado: Reagendar e No-Show */}
                              <div
                                className="relative"
                                ref={isMenuOpen ? menuContainerRef : undefined}
                              >
                                <button
                                  type="button"
                                  data-testid={`agenda-more-actions-${lead.id}`}
                                  aria-haspopup="menu"
                                  aria-expanded={isMenuOpen}
                                  aria-label={`Mais ações para ${lead.companyName}`}
                                  title="Reagendar ou marcar No-Show"
                                  onClick={() =>
                                    setOpenMenuLeadId((prev) =>
                                      prev === lead.id ? null : lead.id
                                    )
                                  }
                                  className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-zinc-800 bg-[#111113] hover:border-zinc-600 text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
                                >
                                  <MoreVertical className="h-4 w-4" />
                                </button>

                                {isMenuOpen && (
                                  <div
                                    role="menu"
                                    aria-label={`Opções de pós-reunião para ${lead.companyName}`}
                                    className="absolute right-0 mt-1.5 w-44 rounded-lg border border-zinc-700 bg-[#111113] shadow-xl py-1 z-30"
                                  >
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => handleStartReschedule(lead)}
                                      className="w-full px-3 py-2 text-left text-xs font-medium text-zinc-200 hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                                    >
                                      <CalendarClock className="h-3.5 w-3.5 text-amber-400" />
                                      <span>Reagendar</span>
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => handleNoShow(lead)}
                                      className="w-full px-3 py-2 text-left text-xs font-medium text-red-300 hover:bg-red-950/40 flex items-center gap-2 cursor-pointer"
                                    >
                                      <XCircle className="h-3.5 w-3.5 text-red-400" />
                                      <span>Marcar No-Show</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {cancellingLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111114] p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <XCircle className="h-4 w-4 text-red-400" />
                <span>Cancelar Reunião — {cancellingLead.companyName}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCancellingLead(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Motivo do Cancelamento
                </label>
                <select
                  value={cancelAgendaReason}
                  onChange={(e) => setCancelAgendaReason(e.target.value)}
                  className="w-full rounded-md border border-zinc-800 bg-[#09090B] px-3 py-2 text-xs text-zinc-100 focus:border-[#F97316] focus:outline-none cursor-pointer"
                >
                  <option value="Cliente desmarcou">Cliente desmarcou</option>
                  <option value="Sem interesse">Sem interesse</option>
                  <option value="Erro de agendamento">Erro de agendamento</option>
                  <option value="Outro motivo">Outro motivo</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-300 mb-1">
                  Mover Lead para a Etapa
                </label>
                <select
                  value={cancelAgendaTargetStatus}
                  onChange={(e) => setCancelAgendaTargetStatus(e.target.value as LeadStatus)}
                  className="w-full rounded-md border border-zinc-800 bg-[#09090B] px-3 py-2 text-xs text-zinc-100 focus:border-[#F97316] focus:outline-none cursor-pointer"
                >
                  <option value="Interesse / Conversa">Interesse / Conversa</option>
                  <option value="Perdido">Perdido</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setCancellingLead(null)}
                className="px-3 py-1.5 rounded-lg border border-zinc-800 bg-[#18181B] text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={() => {
                  const logContent = `❌ Reunião cancelada (Motivo: ${cancelAgendaReason})`;
                  const newLog: ServiceLog = {
                    id: generateUuid(),
                    timestamp: formatNowBR(),
                    author: activeUser,
                    contactType: 'Pessoal',
                    targetStatus: cancelAgendaTargetStatus,
                    content: logContent,
                  };
                  onUpdateLead(
                    {
                      ...cancellingLead,
                      status: cancelAgendaTargetStatus,
                      nextFollowUp: '',
                      meetingTime: '',
                      meetingFormat: 'Online / Meet',
                      meetingUrl: '',
                      prototypeStatus: 'pending',
                      serviceLogs: [newLog, ...(cancellingLead.serviceLogs || [])],
                    },
                    'Reunião cancelada com sucesso!'
                  );
                  setCancellingLead(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white shadow-md cursor-pointer"
              >
                Confirmar Cancelamento
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
