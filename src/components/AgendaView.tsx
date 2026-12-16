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
  Phone,
  Plus,
  Search,
  User,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { Lead, LeadStatus, MeetingFormat, PrototypeStatus, ServiceLog } from '../types/crm';
import {
  AgendaQuickFilter,
  AgendaTypeFilter,
  MEETING_TIME_SHORTCUTS,
  UnifiedAgendaItem,
  buildCallReturnWhatsAppUrl,
  buildMeetingReminderWhatsAppUrl,
  buildSmartUnifiedAgendaGroups,
  buildWhatsAppUrl,
  filterUnifiedAgendaItems,
  formatAgendaDayBadge,
  formatDateBR,
  generateUuid,
  getAgendaDiagnosticSummary,
  getNextPrototypeStatus,
  getOwnerInitial,
  getUnifiedAgendaCounts,
  getUnifiedAgendaItems,
  isScheduledMeetingLead,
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
      'border-red-300 dark:border-red-500/35 bg-red-50 dark:bg-red-500/10 hover:bg-red-100 dark:hover:bg-red-500/20 text-red-700 dark:text-red-200',
  },
  in_progress: {
    label: '🟡 Em Produção',
    toastLabel: 'Status do modelo alterado para Em Produção.',
    className:
      'border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/20 text-amber-800 dark:text-amber-200',
  },
  ready: {
    label: '🟢 Modelo Pronto',
    toastLabel: 'Modelo marcado como Pronto para apresentar!',
    className:
      'border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-200',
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

function formatGroupCountLabel(items: UnifiedAgendaItem[]): string {
  const meetings = items.filter((i) => i.entryType === 'meeting').length;
  const calls = items.length - meetings;
  if (calls === 0) {
    return `${meetings} ${meetings === 1 ? 'reunião' : 'reuniões'}`;
  }
  if (meetings === 0) {
    return `${calls} ${calls === 1 ? 'retorno' : 'retornos'}`;
  }
  return `${items.length} (${meetings}R · ${calls}L)`;
}

export function AgendaView({
  leads,
  teamMembers,
  activeUser,
  onSelectLead,
  onUpdateLead,
}: AgendaViewProps) {
  const [typeFilter, setTypeFilter] = useState<AgendaTypeFilter>('all');
  const [protoFilter, setProtoFilter] = useState<string>('all');
  const [quickFilter, setQuickFilter] = useState<AgendaQuickFilter>('all');
  const [search, setSearch] = useState<string>('');

  // Inline editors keyed by UnifiedAgendaItem.key
  const [editingTimeItemKey, setEditingTimeItemKey] = useState<string | null>(null);
  const [inlineTimeValue, setInlineTimeValue] = useState<string>('14:00');

  const [editingProtoLinkLeadId, setEditingProtoLinkLeadId] = useState<string | null>(null);
  const [inlineProtoLink, setInlineProtoLink] = useState<string>('');

  const [reschedulingItemKey, setReschedulingItemKey] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleTime, setRescheduleTime] = useState<string>('');

  const [openMenuItemKey, setOpenMenuItemKey] = useState<string | null>(null);
  const [cancellingLead, setCancellingLead] = useState<Lead | null>(null);
  const [cancelAgendaReason, setCancelAgendaReason] = useState('Cliente desmarcou');
  const [cancelAgendaTargetStatus, setCancelAgendaTargetStatus] =
    useState<LeadStatus>('Interesse / Conversa');
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openMenuItemKey) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuItemKey(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenuItemKey(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuItemKey]);

  const allUnifiedItems = useMemo(() => getUnifiedAgendaItems(leads), [leads]);

  const quickCounts = useMemo(
    () => getUnifiedAgendaCounts(allUnifiedItems),
    [allUnifiedItems]
  );

  const filteredItems = useMemo(
    () =>
      filterUnifiedAgendaItems(allUnifiedItems, {
        typeFilter,
        quickFilter,
        search,
        prototypeStatus: protoFilter,
      }),
    [allUnifiedItems, typeFilter, quickFilter, search, protoFilter]
  );

  const leftPartner = teamMembers[0] || 'Cláudio';
  const rightPartner = teamMembers[1] || 'Elis';

  const partnerColumns = useMemo(() => {
    const rightItems = filteredItems.filter((item) => item.assignedPartner === rightPartner);
    const leftItems = filteredItems.filter((item) => item.assignedPartner !== rightPartner);

    return [
      {
        id: 'left',
        partner: leftPartner,
        items: leftItems,
        overdueCount: leftItems.filter((i) => i.bucket === 'overdue').length,
        groups: buildSmartUnifiedAgendaGroups(leftItems),
      },
      {
        id: 'right',
        partner: rightPartner,
        items: rightItems,
        overdueCount: rightItems.filter((i) => i.bucket === 'overdue').length,
        groups: buildSmartUnifiedAgendaGroups(rightItems),
      },
    ];
  }, [filteredItems, leftPartner, rightPartner]);

  const handleCyclePrototypeStatus = (lead: Lead) => {
    const nextStatus = getNextPrototypeStatus(lead.prototypeStatus);
    onUpdateLead(
      { ...lead, prototypeStatus: nextStatus },
      PROTOTYPE_BADGE_META[nextStatus].toastLabel
    );
  };

  const handleSaveInlineTime = (item: UnifiedAgendaItem, timeValue: string) => {
    const cleaned = timeValue.trim();
    if (!cleaned) return;
    if (item.entryType === 'call_return') {
      onUpdateLead(
        {
          ...item.lead,
          ...(item.sourceField === 'nextFollowUp' && !item.lead.nextCallDate
            ? { nextCallDate: item.dateStr }
            : {}),
          nextCallTime: cleaned,
          followUpOwner: item.lead.followUpOwner || item.assignedPartner,
        },
        `Horário de retorno definido para ${cleaned}!`
      );
    } else {
      onUpdateLead(
        {
          ...item.lead,
          meetingTime: cleaned,
          followUpOwner: item.lead.followUpOwner || item.assignedPartner,
        },
        `Horário definido para ${cleaned}!`
      );
    }
    setEditingTimeItemKey(null);
  };

  const handleSaveInlineProtoLink = (lead: Lead) => {
    const cleaned = inlineProtoLink.trim();
    onUpdateLead(
      {
        ...lead,
        prototypeUrl: cleaned,
        prototypeStatus:
          cleaned && (lead.prototypeStatus || 'pending') === 'pending'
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
      targetStatus: 'Proposta Enviada',
      content: 'Reunião concluída e apresentação do modelo realizada.',
    };
    onUpdateLead(
      {
        ...lead,
        status: 'Proposta Enviada',
        nextFollowUp: '',
        meetingTime: '',
        serviceLogs: [newLog, ...(lead.serviceLogs || [])],
      },
      'Reunião concluída e registrada no histórico!'
    );
  };

  const handleConcludeCallReturn = (item: UnifiedAgendaItem) => {
    const noteSuffix = item.note ? ` (${item.note})` : '';
    const newLog: ServiceLog = {
      id: generateUuid(),
      timestamp: formatNowBR(),
      author: activeUser,
      contactType: 'Ligação',
      targetStatus: item.lead.status,
      content: `📞 Retorno / ligação concluída pela Agenda${noteSuffix}.`,
    };
    const shouldClearFollowUp =
      item.sourceField === 'nextFollowUp' || !isScheduledMeetingLead(item.lead);
    onUpdateLead(
      {
        ...item.lead,
        nextCallDate: '',
        nextCallTime: '',
        nextCallNote: '',
        followUpOwner: '',
        ...(shouldClearFollowUp ? { nextFollowUp: '' } : {}),
        serviceLogs: [newLog, ...(item.lead.serviceLogs || [])],
      },
      'Retorno concluído e registrado no histórico!'
    );
  };

  const handleCancelCallReturn = (item: UnifiedAgendaItem) => {
    setOpenMenuItemKey(null);
    const shouldClearFollowUp =
      item.sourceField === 'nextFollowUp' || !isScheduledMeetingLead(item.lead);
    onUpdateLead(
      {
        ...item.lead,
        nextCallDate: '',
        nextCallTime: '',
        nextCallNote: '',
        followUpOwner: '',
        ...(shouldClearFollowUp ? { nextFollowUp: '' } : {}),
      },
      'Retorno removido da agenda.'
    );
  };

  const handleNoShow = (lead: Lead) => {
    setOpenMenuItemKey(null);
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

  const handleStartReschedule = (item: UnifiedAgendaItem) => {
    setOpenMenuItemKey(null);
    setReschedulingItemKey(item.key);
    setRescheduleDate(item.dateStr || '');
    setRescheduleTime(item.timeStr || (item.entryType === 'call_return' ? '09:00' : '14:00'));
  };

  const handleConfirmReschedule = (item: UnifiedAgendaItem) => {
    if (!rescheduleDate) return;
    const formattedDate = formatDateBR(rescheduleDate).slice(0, 5);
    const timePart = rescheduleTime ? ` às ${rescheduleTime}` : '';

    if (item.entryType === 'call_return') {
      const newLog: ServiceLog = {
        id: generateUuid(),
        timestamp: formatNowBR(),
        author: activeUser,
        contactType: 'Ligação',
        targetStatus: item.lead.status,
        scheduledBadge: `📞 Retorno reagendado para ${formattedDate}${timePart}`,
        content: `Retorno / ligação reagendado para ${formatDateBR(rescheduleDate)}${timePart}.`,
      };
      onUpdateLead(
        {
          ...item.lead,
          nextCallDate: rescheduleDate,
          nextCallTime: rescheduleTime,
          followUpOwner: item.lead.followUpOwner || item.assignedPartner,
          ...(item.sourceField === 'nextFollowUp' ? { nextFollowUp: rescheduleDate } : {}),
          serviceLogs: [newLog, ...(item.lead.serviceLogs || [])],
        },
        'Retorno reagendado com sucesso!'
      );
      setReschedulingItemKey(null);
      return;
    }

    const nextMeetingStatus: LeadStatus =
      item.lead.status === 'Proposta Enviada' ? 'Proposta Enviada' : 'Agendados';
    const newLog: ServiceLog = {
      id: generateUuid(),
      timestamp: formatNowBR(),
      author: activeUser,
      contactType: 'WhatsApp',
      targetStatus: nextMeetingStatus,
      scheduledBadge: `📅 Reunião reagendada para ${formattedDate}${timePart}`,
      content: `Reunião reagendada para ${formatDateBR(rescheduleDate)}${timePart}.`,
    };
    onUpdateLead(
      {
        ...item.lead,
        status: nextMeetingStatus,
        nextFollowUp: rescheduleDate,
        meetingTime: rescheduleTime,
        followUpOwner: item.lead.followUpOwner || item.assignedPartner,
        serviceLogs: [newLog, ...(item.lead.serviceLogs || [])],
      },
      'Reunião reagendada com sucesso!'
    );
    setReschedulingItemKey(null);
  };

  return (
    <section aria-label="Agenda de Contatos" className="flex flex-col gap-4">
      {/* 1. Cabeçalho Unificado com Busca Rápida e Pílulas Globais */}
      <header className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-xs dark:shadow-none p-3.5 sm:p-4 flex flex-col gap-3 transition-colors">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
              <Calendar className="h-5 w-5 text-[#F97316] shrink-0" />
              <span>Agenda de Contatos</span>
              <span className="font-mono tabular-nums text-xs font-semibold text-slate-500 dark:text-zinc-300">
                ({filteredItems.length})
              </span>
            </h1>
            <p className="text-xs text-slate-600 dark:text-[#E4E4E7]/85 mt-0.5">
              Controle de ligações, retornos e reuniões agendadas por sócio em ordem de prioridade.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
            <div className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar empresa, decisor ou telefone..."
                aria-label="Buscar compromisso por empresa, decisor ou telefone"
                className="w-full rounded-md border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:border-[#F97316] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filtrar agenda por status do modelo"
              value={protoFilter}
              onChange={(e) => setProtoFilter(e.target.value)}
              className="rounded-md border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:border-[#F97316] focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-white">Status do Modelo</option>
              <option value="pending" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-white">🔴 Pendente</option>
              <option value="in_progress" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-white">🟡 Em Produção</option>
              <option value="ready" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-white">🟢 Modelo Pronto</option>
            </select>
          </div>
        </div>

        {/* Pílulas de Tipo e Filtro Rápido (Aplicadas simultaneamente nas 2 colunas) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-zinc-800/80">
          <div
            role="tablist"
            aria-label="Filtros rápidos da agenda"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={typeFilter === 'all' && quickFilter === 'all'}
              data-testid="agenda-pill-all"
              onClick={() => {
                setTypeFilter('all');
                setQuickFilter('all');
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                typeFilter === 'all' && quickFilter === 'all'
                  ? 'border-[#F97316] bg-orange-50 dark:bg-[#F97316]/15 text-orange-700 dark:text-white font-semibold'
                  : 'border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#18181B] text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-zinc-600'
              }`}
            >
              <span>Tudo</span>
              <span className="font-mono tabular-nums text-[11px] opacity-90">
                ({quickCounts.all})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={typeFilter === 'meeting'}
              data-testid="agenda-pill-meetings"
              onClick={() => setTypeFilter((prev) => (prev === 'meeting' ? 'all' : 'meeting'))}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                typeFilter === 'meeting'
                  ? 'border-[#F97316] bg-orange-50 dark:bg-[#F97316]/15 text-orange-700 dark:text-white font-semibold'
                  : 'border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#18181B] text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-zinc-600'
              }`}
            >
              <span aria-hidden="true">📅</span>
              <span>Reuniões</span>
              <span className="font-mono tabular-nums text-[11px] opacity-90">
                ({quickCounts.meetings})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={typeFilter === 'call_return'}
              data-testid="agenda-pill-calls"
              onClick={() =>
                setTypeFilter((prev) => (prev === 'call_return' ? 'all' : 'call_return'))
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                typeFilter === 'call_return'
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-white font-semibold'
                  : 'border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-950/20 text-blue-700 dark:text-blue-200 hover:border-blue-400'
              }`}
            >
              <span aria-hidden="true">📞</span>
              <span>Ligações / Retornos</span>
              <span className="font-mono tabular-nums text-[11px] opacity-90">
                ({quickCounts.callReturns})
              </span>
            </button>

            <span className="hidden sm:inline-block h-4 w-px bg-slate-200 dark:bg-zinc-800 mx-0.5" aria-hidden="true" />

            <button
              type="button"
              role="tab"
              aria-selected={quickFilter === 'overdue'}
              data-testid="agenda-pill-overdue"
              onClick={() => setQuickFilter((prev) => (prev === 'overdue' ? 'all' : 'overdue'))}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                quickFilter === 'overdue'
                  ? 'border-red-500 bg-red-50 dark:bg-red-500/20 text-red-700 dark:text-white font-semibold'
                  : quickCounts.overdue > 0
                    ? 'border-red-200 dark:border-red-500/35 bg-red-50/80 dark:bg-red-950/25 text-red-700 dark:text-red-200 hover:border-red-400'
                    : 'border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#18181B] text-slate-400 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-zinc-700'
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
              onClick={() =>
                setQuickFilter((prev) => (prev === 'today_tomorrow' ? 'all' : 'today_tomorrow'))
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                quickFilter === 'today_tomorrow'
                  ? 'border-[#F97316] bg-orange-50 dark:bg-[#F97316]/15 text-orange-700 dark:text-white font-semibold'
                  : 'border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#18181B] text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-zinc-600'
              }`}
            >
              <span aria-hidden="true">🔥</span>
              <span>Hoje & Amanhã</span>
              <span className="font-mono tabular-nums text-[11px] opacity-90">
                ({quickCounts.todayTomorrow})
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={quickFilter === 'missing_model'}
              data-testid="agenda-pill-missing-model"
              onClick={() =>
                setQuickFilter((prev) => (prev === 'missing_model' ? 'all' : 'missing_model'))
              }
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                quickFilter === 'missing_model'
                  ? 'border-[#F97316] bg-orange-50 dark:bg-[#F97316]/15 text-orange-700 dark:text-white font-semibold'
                  : quickCounts.missingModel > 0
                    ? 'border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/15 text-amber-800 dark:text-amber-200 hover:border-amber-400'
                    : 'border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#18181B] text-slate-400 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              <span aria-hidden="true">🛠️</span>
              <span>Falta Criar Modelo</span>
              <span className="font-mono tabular-nums text-[11px] opacity-90">
                ({quickCounts.missingModel})
              </span>
            </button>
          </div>

          {(typeFilter !== 'all' ||
            quickFilter !== 'all' ||
            protoFilter !== 'all' ||
            search.trim() !== '') && (
            <button
              type="button"
              onClick={() => {
                setTypeFilter('all');
                setQuickFilter('all');
                setProtoFilter('all');
                setSearch('');
              }}
              className="self-start sm:self-auto inline-flex items-center gap-1 text-xs text-slate-500 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
            >
              <X className="h-3.5 w-3.5" />
              <span>Limpar filtros</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Divisão em 2 Colunas Lado a Lado por Sócio (50% / 50%) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {partnerColumns.map((col) => {
          const isCurrentOperator = activeUser === col.partner;
          return (
            <section
              key={col.id}
              data-testid={`agenda-partner-col-${col.partner}`}
              aria-label={`Agenda de ${col.partner}`}
              className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111113] shadow-xs dark:shadow-none flex flex-col overflow-visible transition-colors"
            >
              {/* Cabeçalho da Coluna do Sócio */}
              <div className="px-4 py-3 border-b border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B]/90 rounded-t-xl flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`h-7 w-7 rounded-full border text-xs font-bold flex items-center justify-center shrink-0 ${
                      isCurrentOperator
                        ? 'bg-orange-50 dark:bg-[#F97316]/20 border-[#F97316] text-orange-700 dark:text-white'
                        : 'bg-slate-200 dark:bg-zinc-800 border-slate-300 dark:border-zinc-700 text-slate-700 dark:text-white'
                    }`}
                  >
                    <User className="h-3.5 w-3.5" />
                  </span>
                  <h2 className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
                    👤 AGENDA — {col.partner.toUpperCase()}
                  </h2>
                  {isCurrentOperator && (
                    <span className="rounded border border-orange-300 dark:border-[#F97316]/50 bg-orange-50 dark:bg-[#F97316]/15 px-1.5 py-0.5 text-[10px] font-bold text-orange-700 dark:text-orange-200 whitespace-nowrap">
                      Você
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    data-testid={`agenda-col-count-${col.partner}`}
                    className="inline-flex items-center rounded-full border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181B] px-2.5 py-0.5 text-xs font-mono tabular-nums font-semibold text-slate-800 dark:text-white"
                  >
                    {col.items.length} {col.items.length === 1 ? 'compromisso' : 'compromissos'}
                  </span>
                  <span
                    data-testid={`agenda-col-overdue-${col.partner}`}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-mono tabular-nums font-semibold ${
                      col.overdueCount > 0
                        ? 'border-red-200 dark:border-red-500/50 bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-200'
                        : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#18181B] text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    {col.overdueCount > 0 ? '⚠️' : '✓'} {col.overdueCount}{' '}
                    {col.overdueCount === 1 ? 'atrasado' : 'atrasados'}
                  </span>
                </div>
              </div>

              {/* Lista Cronológica Agrupada Dentro da Coluna */}
              <div className="p-3 flex flex-col gap-3">
                {col.groups.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B]/50 py-12 px-4 text-center">
                    <Calendar className="h-7 w-7 text-slate-400 dark:text-zinc-600 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-slate-800 dark:text-white">
                      Nenhum compromisso para {col.partner}.
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                      Agende um retorno ou atribua um contato para {col.partner} no dossiê do lead.
                    </p>
                  </div>
                ) : (
                  col.groups.map((group) => {
                    const isOverdueGroup = group.key === 'overdue';
                    const isTodayGroup = group.key === 'today';

                    return (
                      <div
                        key={`${col.partner}:${group.key}`}
                        data-testid={`agenda-group-${col.partner}-${group.key}`}
                        className={`rounded-xl border bg-slate-50/70 dark:bg-[#0D0D12]/80 overflow-visible ${
                          isOverdueGroup
                            ? 'border-slate-200 dark:border-zinc-800 border-l-2 border-l-red-500/80'
                            : isTodayGroup
                              ? 'border-orange-300 dark:border-orange-500/40'
                              : 'border-slate-200 dark:border-zinc-800'
                        }`}
                      >
                        <div
                          className={`px-3 py-2 border-b border-slate-200 dark:border-zinc-800/80 rounded-t-xl flex items-center justify-between gap-2 ${
                            isOverdueGroup
                              ? 'bg-red-50 dark:bg-red-950/25'
                              : isTodayGroup
                                ? 'bg-orange-50 dark:bg-orange-950/25'
                                : 'bg-slate-100/80 dark:bg-[#09090B]/80'
                          }`}
                        >
                          <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                            {group.label}
                          </h3>
                          <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                            {formatGroupCountLabel(group.items)}
                          </span>
                        </div>

                        <div className="p-2.5 flex flex-col gap-2.5">
                          {group.items.map((item) => {
                            const {
                              lead,
                              bucket,
                              dateStr,
                              timeStr,
                              entryType,
                              key,
                              note,
                              assignedPartner,
                            } = item;
                            const isCallReturn = entryType === 'call_return';
                            const protoStatus: PrototypeStatus = lead.prototypeStatus || 'pending';
                            const protoMeta = PROTOTYPE_BADGE_META[protoStatus];
                            const prototypeHref = normalizeExternalUrl(lead.prototypeUrl || '');
                            const meetingHref = normalizeExternalUrl(lead.meetingUrl || '');
                            const whatsappHref = isCallReturn
                              ? buildCallReturnWhatsAppUrl(lead, note) || buildWhatsAppUrl(lead.phone)
                              : buildMeetingReminderWhatsAppUrl(lead) || buildWhatsAppUrl(lead.phone);
                            const telHref = lead.phone
                              ? `tel:${lead.phone.replace(/[^\d+]/g, '')}`
                              : null;
                            const dayBadge = formatAgendaDayBadge(dateStr, bucket);
                            const formatChip = formatMeetingFormatChip(lead.meetingFormat);
                            const diagnosticSummary = getAgendaDiagnosticSummary(lead);

                            const isEditingTime = editingTimeItemKey === key;
                            const isEditingProtoLink =
                              !isCallReturn && editingProtoLinkLeadId === lead.id;
                            const isRescheduling = reschedulingItemKey === key;
                            const isMenuOpen = openMenuItemKey === key;
                            const isDelegated = Boolean(
                              lead.followUpOwner?.trim() && lead.followUpOwner.trim() !== lead.owner
                            );

                            return (
                              <article
                                key={key}
                                data-testid={
                                  isCallReturn ? `agenda-call-row-${lead.id}` : `agenda-row-${lead.id}`
                                }
                                className={`rounded-xl border bg-white dark:bg-[#18181B] shadow-xs dark:shadow-none p-3 flex flex-col gap-3 transition-colors ${
                                  isCallReturn
                                    ? 'border-blue-200 dark:border-blue-500/30 hover:border-blue-400 dark:hover:border-blue-400/60'
                                    : 'border-slate-200 dark:border-[#27272A] hover:border-slate-400 dark:hover:border-zinc-500'
                                }`}
                              >
                                {/* Top: Date/Time Card + Lead Context */}
                                <div className="flex flex-col sm:flex-row sm:items-stretch gap-3 min-w-0">
                                  {/* Bloco Data / Hora */}
                                  <div
                                    className={`w-full sm:w-[128px] shrink-0 rounded-lg border bg-slate-50 dark:bg-[#09090B] px-2.5 py-2 flex sm:flex-col items-center sm:items-start justify-between sm:justify-center gap-1 ${
                                      isCallReturn
                                        ? 'border-blue-200 dark:border-blue-500/35'
                                        : 'border-slate-200 dark:border-zinc-800'
                                    }`}
                                  >
                                    <span
                                      className={`text-[11px] font-bold uppercase tracking-wider leading-none ${
                                        dayBadge.tone === 'overdue'
                                          ? 'text-red-600 dark:text-red-400'
                                          : isCallReturn &&
                                              (dayBadge.tone === 'today' || dayBadge.tone === 'tomorrow')
                                            ? 'text-blue-600 dark:text-blue-300'
                                            : dayBadge.tone === 'today' || dayBadge.tone === 'tomorrow'
                                              ? 'text-orange-600 dark:text-[#F97316]'
                                              : 'text-slate-700 dark:text-zinc-200'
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
                                          className="w-full rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181B] px-1.5 py-1 text-xs font-mono text-slate-900 dark:text-white focus:border-[#F97316] focus:outline-none"
                                        />
                                        <div className="flex flex-wrap gap-1">
                                          {MEETING_TIME_SHORTCUTS.slice(0, 4).map((slot) => (
                                            <button
                                              key={slot}
                                              type="button"
                                              onClick={() => handleSaveInlineTime(item, slot)}
                                              className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181B] hover:border-[#F97316] text-[10px] font-mono text-slate-800 dark:text-white cursor-pointer"
                                            >
                                              {slot}
                                            </button>
                                          ))}
                                        </div>
                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => handleSaveInlineTime(item, inlineTimeValue)}
                                            className="flex-1 rounded bg-[#F97316] hover:bg-[#EA580C] px-1.5 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                                          >
                                            Salvar
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setEditingTimeItemKey(null)}
                                            aria-label="Cancelar edição de horário"
                                            className="p-0.5 text-slate-500 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                          >
                                            <X className="h-3 w-3" />
                                          </button>
                                        </div>
                                      </div>
                                    ) : timeStr ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingTimeItemKey(key);
                                          setInlineTimeValue(timeStr);
                                        }}
                                        title="Clique para alterar o horário"
                                        className={`group/time inline-flex items-baseline gap-1 font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white leading-tight transition-colors cursor-pointer ${
                                          isCallReturn
                                            ? 'hover:text-blue-600 dark:hover:text-blue-300'
                                            : 'hover:text-[#F97316]'
                                        }`}
                                      >
                                        <span>{timeStr}</span>
                                        <Pencil className="h-2.5 w-2.5 opacity-0 group-hover/time:opacity-80 transition-opacity" />
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        data-testid={
                                          isCallReturn
                                            ? `agenda-call-set-time-${lead.id}`
                                            : `agenda-set-time-${lead.id}`
                                        }
                                        onClick={() => {
                                          setEditingTimeItemKey(key);
                                          setInlineTimeValue(isCallReturn ? '09:00' : '14:00');
                                        }}
                                        className={`inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181B] px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-white transition-colors cursor-pointer whitespace-nowrap ${
                                          isCallReturn
                                            ? 'hover:border-blue-400 hover:text-blue-700 dark:hover:text-blue-200'
                                            : 'hover:border-[#F97316] hover:text-orange-600 dark:hover:text-orange-200'
                                        }`}
                                      >
                                        <Plus className="h-3 w-3" />
                                        <span>Definir hora</span>
                                      </button>
                                    )}

                                    {isCallReturn ? (
                                      <span className="text-[11px] text-blue-600 dark:text-blue-300 flex items-center gap-1 whitespace-nowrap font-medium">
                                        <Phone className="h-3 w-3 shrink-0" />
                                        <span>Retorno</span>
                                      </span>
                                    ) : (
                                      <span className="text-[11px] text-slate-500 dark:text-zinc-300 flex items-center gap-1 whitespace-nowrap">
                                        <span aria-hidden="true">{formatChip.icon}</span>
                                        <span>{formatChip.label}</span>
                                      </span>
                                    )}
                                  </div>

                                  {/* Contexto do Lead */}
                                  <div className="min-w-0 flex-1 flex flex-col justify-center gap-1.5">
                                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                      <button
                                        type="button"
                                        onClick={() => onSelectLead(lead)}
                                        className={`font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white transition-colors text-left truncate max-w-full cursor-pointer ${
                                          isCallReturn
                                            ? 'hover:text-blue-600 dark:hover:text-blue-300'
                                            : 'hover:text-[#F97316]'
                                        }`}
                                      >
                                        {lead.companyName}
                                      </button>

                                      {isCallReturn ? (
                                        <span className="inline-flex items-center gap-1 rounded border border-blue-200 dark:border-blue-500/40 bg-blue-50 dark:bg-blue-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:text-blue-200 whitespace-nowrap">
                                          📞 Ligação
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center gap-1 rounded border border-orange-200 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700 dark:text-orange-200 whitespace-nowrap">
                                          📅 Reunião
                                        </span>
                                      )}

                                      <span className="inline-flex items-center rounded border border-slate-200 dark:border-zinc-700 bg-slate-100 dark:bg-[#111113] px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:text-zinc-200 whitespace-nowrap">
                                        {lead.niche || 'Outro'}
                                      </span>

                                      <span
                                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                                          isDelegated
                                            ? 'border-sky-200 dark:border-sky-500/45 bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-200'
                                            : 'border-slate-200 dark:border-zinc-700/80 bg-slate-50 dark:bg-[#09090B] text-slate-700 dark:text-zinc-200'
                                        }`}
                                      >
                                        <span>{getOwnerInitial(assignedPartner)}</span>
                                        <span>Retorno atribuído: {assignedPartner}</span>
                                      </span>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 dark:text-[#E4E4E7] min-w-0">
                                      <span className="text-slate-900 dark:text-white font-medium whitespace-nowrap">
                                        👤 {lead.contactName?.trim() || 'Decisor não informado'}
                                      </span>
                                      {lead.phone && (
                                        <>
                                          <span className="text-slate-400 dark:text-zinc-500" aria-hidden="true">
                                            •
                                          </span>
                                          <span className="font-mono tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                                            📱 {lead.phone}
                                          </span>
                                        </>
                                      )}
                                      <span className="text-slate-400 dark:text-zinc-500" aria-hidden="true">
                                        •
                                      </span>
                                      <span className="text-slate-600 dark:text-[#E4E4E7] truncate max-w-full" title={diagnosticSummary}>
                                        🎯 {diagnosticSummary}
                                      </span>
                                    </div>

                                    {isCallReturn ? (
                                      note ? (
                                        <div className="inline-flex items-center gap-1.5 self-start rounded-md border border-blue-200 dark:border-blue-500/35 bg-blue-50 dark:bg-blue-950/30 px-2 py-0.5 text-xs text-slate-800 dark:text-white">
                                          <span aria-hidden="true">💬</span>
                                          <span>{note}</span>
                                        </div>
                                      ) : (
                                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 italic">
                                          Sem lembrete curto — clique em Dossiê para detalhar.
                                        </span>
                                      )
                                    ) : (
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <button
                                          type="button"
                                          data-testid={`agenda-proto-toggle-${lead.id}`}
                                          onClick={() => handleCyclePrototypeStatus(lead)}
                                          title="Clique para alternar o status do modelo"
                                          className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${protoMeta.className}`}
                                        >
                                          <span>{protoMeta.label}</span>
                                        </button>

                                        {isEditingProtoLink ? (
                                          <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-[200px]">
                                            <input
                                              type="url"
                                              value={inlineProtoLink}
                                              onChange={(e) => setInlineProtoLink(e.target.value)}
                                              placeholder="https://projeto.vercel.app"
                                              aria-label={`URL do modelo para ${lead.companyName}`}
                                              className="flex-1 min-w-[140px] rounded-md border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#09090B] px-2 py-1 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:border-[#F97316] focus:outline-none"
                                            />
                                            <button
                                              type="button"
                                              onClick={() => handleSaveInlineProtoLink(lead)}
                                              className="rounded-md bg-[#F97316] hover:bg-[#EA580C] px-2 py-1 text-xs font-semibold text-white cursor-pointer"
                                            >
                                              Salvar
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setEditingProtoLinkLeadId(null)}
                                              aria-label="Cancelar link do modelo"
                                              className="p-1 text-slate-500 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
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
                                              className="inline-flex items-center gap-1 rounded-md border border-sky-200 dark:border-sky-500/40 bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 px-2 py-0.5 text-[11px] font-semibold text-sky-700 dark:text-sky-200 transition-colors whitespace-nowrap"
                                            >
                                              <Link2 className="h-3 w-3" />
                                              <span>Abrir Modelo</span>
                                            </a>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setEditingProtoLinkLeadId(lead.id);
                                                setInlineProtoLink(lead.prototypeUrl || '');
                                              }}
                                              title="Editar link do modelo"
                                              aria-label={`Editar link do modelo de ${lead.companyName}`}
                                              className="p-1 rounded border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#111113] text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-zinc-600 cursor-pointer"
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
                                            className="inline-flex items-center gap-1 rounded-md border border-dashed border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#111113] hover:border-slate-400 dark:hover:border-zinc-500 hover:text-slate-900 dark:hover:text-white px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-zinc-300 transition-colors cursor-pointer whitespace-nowrap"
                                          >
                                            <Plus className="h-3 w-3" />
                                            <span>Colar Link</span>
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Bottom Actions Bar */}
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-zinc-800/80">
                                  {isRescheduling ? (
                                    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-orange-300 dark:border-orange-500/40 bg-orange-50/40 dark:bg-[#09090B] p-1.5 w-full">
                                      <input
                                        type="date"
                                        aria-label={isCallReturn ? 'Nova data do retorno' : 'Nova data da reunião'}
                                        value={rescheduleDate}
                                        onChange={(e) => setRescheduleDate(e.target.value)}
                                        className="rounded border border-slate-300 dark:border-zinc-800 bg-white dark:bg-[#111113] px-2 py-1 text-xs text-slate-900 dark:text-white focus:border-[#F97316] focus:outline-none"
                                      />
                                      <input
                                        type="time"
                                        aria-label={isCallReturn ? 'Novo horário do retorno' : 'Novo horário da reunião'}
                                        value={rescheduleTime}
                                        onChange={(e) => setRescheduleTime(e.target.value)}
                                        className="rounded border border-slate-300 dark:border-zinc-800 bg-white dark:bg-[#111113] px-2 py-1 text-xs text-slate-900 dark:text-white focus:border-[#F97316] focus:outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => handleConfirmReschedule(item)}
                                        aria-label="Confirmar reagendamento"
                                        className="inline-flex items-center gap-1 rounded bg-[#F97316] hover:bg-[#EA580C] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                                      >
                                        <Check className="h-3.5 w-3.5" />
                                        <span>Confirmar</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setReschedulingItemKey(null)}
                                        aria-label="Cancelar reagendamento"
                                        className="p-1 rounded text-slate-500 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                                      >
                                        <X className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex flex-wrap items-center gap-1.5 w-full justify-end">
                                      <button
                                        type="button"
                                        onClick={() => onSelectLead(lead)}
                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#111113] hover:border-slate-400 dark:hover:border-zinc-500 text-slate-800 dark:text-white px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                                      >
                                        <FolderOpen className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-300" />
                                        <span>Dossiê</span>
                                      </button>

                                      {isCallReturn && telHref && (
                                        <a
                                          href={telHref}
                                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 dark:border-blue-500/40 bg-blue-50 dark:bg-blue-600/20 hover:bg-blue-100 dark:hover:bg-blue-600/30 px-2.5 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-100 transition-colors whitespace-nowrap"
                                        >
                                          <Phone className="h-3.5 w-3.5 text-blue-600 dark:text-blue-300" />
                                          <span>Ligar</span>
                                        </a>
                                      )}

                                      {whatsappHref && (
                                        <a
                                          href={whatsappHref}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-100 transition-colors whitespace-nowrap"
                                        >
                                          <MessageCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" />
                                          <span>WhatsApp</span>
                                        </a>
                                      )}

                                      {!isCallReturn && meetingHref && (
                                        <a
                                          href={meetingHref}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="inline-flex items-center gap-1 rounded-lg bg-[#F97316] hover:bg-[#EA580C] px-2.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                                        >
                                          <Video className="h-3.5 w-3.5" />
                                          <span>Entrar</span>
                                        </a>
                                      )}

                                      <button
                                        type="button"
                                        data-testid={
                                          isCallReturn
                                            ? `agenda-call-conclude-${lead.id}`
                                            : `agenda-conclude-${lead.id}`
                                        }
                                        onClick={() =>
                                          isCallReturn
                                            ? handleConcludeCallReturn(item)
                                            : handleConcludeMeeting(lead)
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-100 transition-colors cursor-pointer whitespace-nowrap"
                                      >
                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" />
                                        <span>Concluir</span>
                                      </button>

                                      <div
                                        className="relative"
                                        ref={isMenuOpen ? menuContainerRef : undefined}
                                      >
                                        <button
                                          type="button"
                                          data-testid={
                                            isCallReturn
                                              ? `agenda-call-more-actions-${lead.id}`
                                              : `agenda-more-actions-${lead.id}`
                                          }
                                          aria-haspopup="menu"
                                          aria-expanded={isMenuOpen}
                                          aria-label={`Mais ações para ${lead.companyName}`}
                                          title={
                                            isCallReturn
                                              ? 'Reagendar ou cancelar retorno'
                                              : 'Reagendar, cancelar ou marcar No-Show'
                                          }
                                          onClick={() =>
                                            setOpenMenuItemKey((prev) => (prev === key ? null : key))
                                          }
                                          className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#111113] hover:border-slate-400 dark:hover:border-zinc-600 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                                        >
                                          <MoreVertical className="h-4 w-4" />
                                        </button>

                                        {isMenuOpen && (
                                          <div
                                            role="menu"
                                            aria-label={`Opções para ${lead.companyName}`}
                                            className="absolute right-0 mt-1.5 w-48 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-[#111113] shadow-xl py-1 z-30"
                                          >
                                            <button
                                              type="button"
                                              role="menuitem"
                                              onClick={() => handleStartReschedule(item)}
                                              className="w-full px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                                            >
                                              <CalendarClock className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />
                                              <span>
                                                {isCallReturn ? 'Reagendar Retorno' : 'Reagendar'}
                                              </span>
                                            </button>

                                            {isCallReturn ? (
                                              <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => handleCancelCallReturn(item)}
                                                className="w-full px-3 py-2 text-left text-xs font-medium text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 cursor-pointer"
                                              >
                                                <XCircle className="h-3.5 w-3.5 text-red-500 dark:text-red-400" />
                                                <span>Cancelar Retorno</span>
                                              </button>
                                            ) : (
                                              <>
                                                <button
                                                  type="button"
                                                  role="menuitem"
                                                  onClick={() => {
                                                    setOpenMenuItemKey(null);
                                                    setCancelAgendaReason('Cliente desmarcou');
                                                    setCancelAgendaTargetStatus('Interesse / Conversa');
                                                    setCancellingLead(lead);
                                                  }}
                                                  className="w-full px-3 py-2 text-left text-xs font-medium text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 flex items-center gap-2 cursor-pointer"
                                                >
                                                  <XCircle className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400" />
                                                  <span>Cancelar Reunião</span>
                                                </button>
                                                <button
                                                  type="button"
                                                  role="menuitem"
                                                  onClick={() => handleNoShow(lead)}
                                                  className="w-full px-3 py-2 text-left text-xs font-medium text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-2 cursor-pointer"
                                                >
                                                  <XCircle className="h-3.5 w-3.5 text-red-500 dark:text-red-400" />
                                                  <span>Marcar No-Show</span>
                                                </button>
                                              </>
                                            )}
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>

      {cancellingLead && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <XCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                <span>Cancelar Reunião — {cancellingLead.companyName}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCancellingLead(null)}
                className="text-slate-500 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-white mb-1">
                  Motivo do Cancelamento
                </label>
                <select
                  value={cancelAgendaReason}
                  onChange={(e) => setCancelAgendaReason(e.target.value)}
                  className="w-full rounded-md border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#F97316] focus:outline-none cursor-pointer"
                >
                  <option value="Cliente desmarcou" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-white">Cliente desmarcou</option>
                  <option value="Sem interesse" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-white">Sem interesse</option>
                  <option value="Erro de agendamento" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-white">Erro de agendamento</option>
                  <option value="Outro motivo" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-white">Outro motivo</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-white mb-1">
                  Mover Lead para a Etapa
                </label>
                <select
                  value={cancelAgendaTargetStatus}
                  onChange={(e) => setCancelAgendaTargetStatus(e.target.value as LeadStatus)}
                  className="w-full rounded-md border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-[#F97316] focus:outline-none cursor-pointer"
                >
                  <option value="Interesse / Conversa" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-white">Interesse / Conversa</option>
                  <option value="Perdido" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-white">Perdido</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setCancellingLead(null)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#18181B] text-xs font-medium text-slate-700 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white cursor-pointer"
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
