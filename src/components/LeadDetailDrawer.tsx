import { Component, ErrorInfo, ReactNode, useEffect, useRef, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  FileText,
  Layers,
  MessageCircle,
  Phone,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  User,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import {
  LEAD_STATUSES,
  Lead,
  LeadStatus,
  MeetingFormat,
  PrototypeChecklist,
  PrototypeStatus,
  ServiceLog,
} from '../types/crm';
import {
  buildMeetingReminderWhatsAppUrl,
  buildWhatsAppUrl,
  composeDiagnosticValue,
  DEFAULT_PROTOTYPE_CHECKLIST,
  DIAGNOSTIC_TAGS,
  formatDateBR,
  generateUuid,
  getTodayIsoDate,
  MEETING_FORMATS,
  MEETING_TIME_SHORTCUTS,
  normalizeExternalUrl,
  normalizeLead,
  normalizeMeetingFormat,
  normalizePrototypeChecklist,
  normalizePrototypeStatus,
  parseDiagnosticValue,
  toggleDiagnosticTag,
} from '../utils/crmLogic';
import { LeadProposalContractCard } from './LeadProposalContractCard';

interface LeadDetailDrawerProps {
  lead: Lead | null;
  teamMembers: [string, string];
  activeUser: string;
  isConnected?: boolean;
  isSyncing?: boolean;
  isSavingToSheets?: boolean;
  isCorruptedRemoteLogs?: boolean;
  onRefreshFromSheets?: () => void;
  onClose: () => void;
  onSave: (updated: Lead, toastLabel?: string) => void;
  onDelete: (leadId: string) => void;
  onGenerateQuote?: (lead: Lead) => void;
}

type ContactType = 'Ligação' | 'WhatsApp' | 'Pessoal';

function formatCurrentTimestampBR(now: Date = new Date()): string {
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

interface ScheduleContactOptions {
  enabled: boolean;
  date: string;
  time: string;
  format: MeetingFormat;
}

function appendContactRecordToDraft(
  currentDraft: Lead,
  contactType: ContactType,
  text: string,
  targetStatus: LeadStatus,
  author: string,
  schedule?: ScheduleContactOptions
): Lead {
  const isScheduling = Boolean(schedule?.enabled && schedule.date);
  const resolvedStatus: LeadStatus = isScheduling ? 'Reunião / Proposta' : targetStatus;
  const formattedShortDate = isScheduling ? formatDateBR(schedule!.date).slice(0, 5) : '';
  const timeSuffix = isScheduling && schedule!.time ? ` às ${schedule!.time}` : '';
  const scheduledBadge = isScheduling
    ? `📅 Reunião marcada para ${formattedShortDate}${timeSuffix}`
    : undefined;

  const newLog: ServiceLog = {
    id: generateUuid(),
    timestamp: formatCurrentTimestampBR(),
    author: author || currentDraft.owner || 'Cláudio',
    contactType,
    targetStatus: resolvedStatus,
    content: text.trim() || (isScheduling ? `Reunião agendada (${schedule!.format}).` : ''),
    ...(scheduledBadge ? { scheduledBadge } : {}),
  };

  return {
    ...currentDraft,
    callCount: (Number(currentDraft.callCount) || 0) + 1,
    status: resolvedStatus,
    ...(isScheduling
      ? {
          nextFollowUp: schedule!.date,
          meetingTime: schedule!.time,
          meetingFormat: schedule!.format,
          prototypeStatus: 'pending' as PrototypeStatus,
        }
      : {}),
    serviceLogs: [newLog, ...(Array.isArray(currentDraft.serviceLogs) ? currentDraft.serviceLogs : [])],
  };
}

interface ErrorBoundaryProps {
  children: ReactNode;
  onClose: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ModalErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('LeadDetailDrawer ErrorBoundary caught an error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-red-500/40 bg-[#111114] p-6 shadow-2xl flex flex-col gap-4 text-center">
            <h3 className="font-display text-lg font-bold text-red-400">
              Ops! Ocorreu um erro ao carregar o lead
            </h3>
            <p className="text-xs text-zinc-300">
              {this.state.error?.message || 'Dados corrompidos ou incompatíveis detectados.'}
            </p>
            <button
              type="button"
              onClick={this.props.onClose}
              className="mt-2 w-full rounded-lg bg-[#F97316] hover:bg-[#EA580C] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Fechar e Retornar ao Funil
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function hydrateDraftDefaults(source: Lead | null | undefined): Lead {
  return normalizeLead(source);
}

export function LeadDetailDrawer(props: LeadDetailDrawerProps) {
  return (
    <ModalErrorBoundary key={props.lead?.id ?? 'closed'} onClose={props.onClose}>
      <LeadDetailDrawerContent {...props} />
    </ModalErrorBoundary>
  );
}

function LeadDetailDrawerContent({
  lead,
  teamMembers,
  activeUser,
  isConnected = false,
  isSyncing = false,
  isSavingToSheets = false,
  isCorruptedRemoteLogs = false,
  onRefreshFromSheets,
  onClose,
  onSave,
  onDelete,
  onGenerateQuote,
}: LeadDetailDrawerProps) {
  const [draft, setDraft] = useState<Lead | null>(() => (lead ? hydrateDraftDefaults(lead) : null));
  const [activeContactType, setActiveContactType] = useState<ContactType | null>(null);
  const [contactText, setContactText] = useState('');
  const [targetStatus, setTargetStatus] = useState<LeadStatus>(lead?.status || 'Para Prospectar');

  // Smart scheduling inside Ligação / WhatsApp contact form
  const [scheduleInContact, setScheduleInContact] = useState(false);
  const [contactMeetingDate, setContactMeetingDate] = useState(() => getTodayIsoDate());
  const [contactMeetingTime, setContactMeetingTime] = useState('14:00');
  const [contactMeetingFormat, setContactMeetingFormat] = useState<MeetingFormat>('Online / Meet');

  const [copiedField, setCopiedField] = useState<'meeting' | 'prototype' | null>(null);
  const [highlightSchedule, setHighlightSchedule] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isCancellingMeeting, setIsCancellingMeeting] = useState(false);
  const [cancelReason, setCancelReason] = useState('Cliente desmarcou');
  const [cancelTargetStatus, setCancelTargetStatus] = useState<LeadStatus>('Interesse / Conversa');

  const lastLeadIdRef = useRef<string | null>(null);
  const isNotesDirtyRef = useRef(false);
  const isStatusDirtyRef = useRef(false);
  const isDetailsDirtyRef = useRef(false);
  const meetingDateInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!lead) {
      lastLeadIdRef.current = null;
      isNotesDirtyRef.current = false;
      isStatusDirtyRef.current = false;
      isDetailsDirtyRef.current = false;
      setDraft(null);
      setIsCancellingMeeting(false);
      return;
    }

    const hydrated = hydrateDraftDefaults(lead);

    if (lastLeadIdRef.current !== lead.id) {
      lastLeadIdRef.current = lead.id;
      isNotesDirtyRef.current = false;
      isStatusDirtyRef.current = false;
      isDetailsDirtyRef.current = false;
      setDraft(hydrated);
      setActiveContactType(null);
      setContactText('');
      setScheduleInContact(false);
      setContactMeetingDate(lead.nextFollowUp || getTodayIsoDate());
      setContactMeetingTime(lead.meetingTime || '14:00');
      setContactMeetingFormat(normalizeMeetingFormat(lead.meetingFormat));
      setTargetStatus(lead.status);
      setConfirmingDelete(false);
      setCopiedField(null);
      setHighlightSchedule(false);
      setIsCancellingMeeting(false);
      setCancelReason('Cliente desmarcou');
      setCancelTargetStatus('Interesse / Conversa');
      return;
    }

    // Same lead updated via store (local save or background partner sync)
    setDraft((prev) => {
      if (!prev || prev.id !== lead.id) {
        return hydrated;
      }
      if (isDetailsDirtyRef.current) {
        return {
          ...prev,
          serviceLogs: hydrated.serviceLogs,
          callCount: hydrated.callCount,
          updatedAt: hydrated.updatedAt,
          notes: isNotesDirtyRef.current ? prev.notes : hydrated.notes,
          status: isStatusDirtyRef.current ? prev.status : hydrated.status,
        };
      }
      return {
        ...hydrated,
        notes: isNotesDirtyRef.current ? prev.notes : hydrated.notes,
        status: isStatusDirtyRef.current ? prev.status : hydrated.status,
      };
    });
  }, [lead]);

  useEffect(() => {
    if (!lead) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lead, onClose]);

  if (!lead || !draft) return null;

  const serviceLogs = Array.isArray(draft.serviceLogs) ? draft.serviceLogs : [];
  const callLogsCount = serviceLogs.filter((l) => l.contactType === 'Ligação').length;
  const whatsappLogsCount = serviceLogs.filter((l) => l.contactType === 'WhatsApp').length;
  const personalLogsCount = serviceLogs.filter((l) => l.contactType === 'Pessoal').length;

  const whatsappUrl = buildWhatsAppUrl(draft.phone);
  const reminderWhatsappUrl = buildMeetingReminderWhatsAppUrl(draft);
  const meetingJoinUrl = normalizeExternalUrl(draft.meetingUrl || '');
  const prototypePreviewUrl = normalizeExternalUrl(draft.prototypeUrl || '');
  const checklist: PrototypeChecklist = draft.prototypeChecklist || { ...DEFAULT_PROTOTYPE_CHECKLIST };
  const parsedDiagnostic = parseDiagnosticValue(draft.websiteOrSocial);

  const updateDraftFields = (patch: Partial<Lead>) => {
    isDetailsDirtyRef.current = true;
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const handleCopyLink = async (field: 'meeting' | 'prototype', rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((cur) => (cur === field ? null : cur));
      }, 1600);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
  };

  const handleConfirmCancelMeeting = () => {
    const reasonText = cancelReason.trim() || 'Cliente desmarcou';
    const logContent = `❌ Reunião cancelada (Motivo: ${reasonText})`;
    const newLog: ServiceLog = {
      id: generateUuid(),
      timestamp: formatCurrentTimestampBR(),
      author: activeUser || draft.owner,
      contactType: 'Pessoal',
      targetStatus: cancelTargetStatus,
      content: logContent,
    };
    const nextDraft: Lead = {
      ...draft,
      status: cancelTargetStatus,
      nextFollowUp: '',
      meetingTime: '',
      meetingFormat: 'Online / Meet',
      meetingUrl: '',
      prototypeStatus: 'pending',
      serviceLogs: [newLog, ...(Array.isArray(draft.serviceLogs) ? draft.serviceLogs : [])],
    };
    setIsCancellingMeeting(false);
    isNotesDirtyRef.current = false;
    isStatusDirtyRef.current = false;
    isDetailsDirtyRef.current = false;
    setDraft(nextDraft);
    onSave(nextDraft, 'Reunião cancelada com sucesso!');
  };

  const handleOpenContactForm = (type: ContactType) => {
    if (activeContactType === type) {
      setActiveContactType(null);
      setScheduleInContact(false);
    } else {
      setActiveContactType(type);
      setTargetStatus(draft.status);
      setScheduleInContact(false);
      setContactMeetingDate(draft.nextFollowUp || getTodayIsoDate());
      setContactMeetingTime(draft.meetingTime || '14:00');
      setContactMeetingFormat(normalizeMeetingFormat(draft.meetingFormat));
      setContactText(
        type === 'Ligação'
          ? 'Ligação realizada com o decisor.'
          : type === 'WhatsApp'
            ? 'Contato iniciado via WhatsApp.'
            : 'Reunião ou visita presencial realizada.'
      );
    }
  };

  const handleToggleScheduleInContact = () => {
    const nextVal = !scheduleInContact;
    setScheduleInContact(nextVal);
    if (nextVal) {
      setTargetStatus('Reunião / Proposta');
    } else {
      setTargetStatus(draft.status);
    }
  };

  const notesDirty = draft.notes !== lead.notes;

  const handleSaveNotes = () => {
    isNotesDirtyRef.current = false;
    onSave({ ...draft }, 'Anotações salvas e compartilhadas!');
  };

  const handleSaveContactRecord = () => {
    if (!activeContactType) return;
    const isScheduling =
      (activeContactType === 'Ligação' || activeContactType === 'WhatsApp') &&
      scheduleInContact &&
      Boolean(contactMeetingDate);
    if (!contactText.trim() && !isScheduling) return;

    const nextDraft = appendContactRecordToDraft(
      draft,
      activeContactType,
      contactText,
      targetStatus,
      activeUser,
      isScheduling
        ? {
            enabled: true,
            date: contactMeetingDate,
            time: contactMeetingTime,
            format: contactMeetingFormat,
          }
        : undefined
    );

    isNotesDirtyRef.current = false;
    isStatusDirtyRef.current = false;
    isDetailsDirtyRef.current = false;
    setDraft(nextDraft);
    onSave(
      nextDraft,
      isScheduling
        ? 'Reunião agendada e atendimento registrado no funil!'
        : 'Atendimento salvo e compartilhado no perfil!'
    );
    setActiveContactType(null);
    setScheduleInContact(false);
    setContactText('');
  };

  const handleDeleteServiceLog = (logId: string) => {
    const nextDraft: Lead = {
      ...draft,
      serviceLogs: serviceLogs.filter((l) => l.id !== logId),
    };
    isNotesDirtyRef.current = false;
    setDraft(nextDraft);
    onSave(nextDraft, 'Registro de atendimento removido.');
  };

  const handlePostMeetingOutcome = (
    outcome: 'won' | 'proposal_sent' | 'reschedule' | 'lost'
  ) => {
    if (outcome === 'reschedule') {
      setHighlightSchedule(true);
      meetingDateInputRef.current?.focus();
      window.setTimeout(() => setHighlightSchedule(false), 1800);
      return;
    }

    const logContent =
      outcome === 'won'
        ? '✅ Venda fechada (Ganho) após reunião de apresentação.'
        : outcome === 'proposal_sent'
          ? '📄 Proposta comercial enviada após a reunião.'
          : '❌ Lead marcado como Perdido / No-Show.';

    const nextStatus: LeadStatus =
      outcome === 'won'
        ? 'Fechado (Ganho)'
        : outcome === 'lost'
          ? 'Perdido'
          : 'Reunião / Proposta';

    const newLog: ServiceLog = {
      id: generateUuid(),
      timestamp: formatCurrentTimestampBR(),
      author: activeUser || draft.owner,
      contactType: 'Pessoal',
      targetStatus: nextStatus,
      content: logContent,
    };

    const nextDraft: Lead = {
      ...draft,
      status: nextStatus,
      ...(outcome === 'won' || outcome === 'lost'
        ? { nextFollowUp: '', meetingTime: '' }
        : {}),
      serviceLogs: [newLog, ...serviceLogs],
    };

    isNotesDirtyRef.current = false;
    isStatusDirtyRef.current = false;
    isDetailsDirtyRef.current = false;
    setDraft(nextDraft);
    onSave(
      nextDraft,
      outcome === 'won'
        ? 'Parabéns! Venda fechada e salva no funil!'
        : outcome === 'lost'
          ? 'Lead movido para Perdido.'
          : 'Envio de proposta registrado no histórico!'
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.companyName.trim()) return;

    const isScheduling =
      Boolean(activeContactType) &&
      (activeContactType === 'Ligação' || activeContactType === 'WhatsApp') &&
      scheduleInContact &&
      Boolean(contactMeetingDate);

    const finalDraft =
      activeContactType && (contactText.trim() || isScheduling)
        ? appendContactRecordToDraft(
            draft,
            activeContactType,
            contactText,
            targetStatus,
            activeUser,
            isScheduling
              ? {
                  enabled: true,
                  date: contactMeetingDate,
                  time: contactMeetingTime,
                  format: contactMeetingFormat,
                }
              : undefined
          )
        : draft;

    isNotesDirtyRef.current = false;
    isStatusDirtyRef.current = false;
    isDetailsDirtyRef.current = false;
    onSave(finalDraft, 'Alterações salvas!');
    onClose();
  };

  const inputClass =
    'w-full rounded-md border border-zinc-800 bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none';
  const labelClass = 'block text-[11px] font-medium text-zinc-300 mb-0.5 truncate';
  const telHref = draft.phone ? `tel:${draft.phone.replace(/[^\d+]/g, '')}` : null;

  const renderLinkButton = (raw: string, label: string) => {
    const href = normalizeExternalUrl(raw);
    if (!href) return null;
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Abrir ${label}`}
        className="inline-flex items-center gap-1 text-[11px] text-orange-400 hover:text-orange-300 hover:underline shrink-0"
      >
        <ExternalLink className="h-3 w-3" />
        <span>Abrir</span>
      </a>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-lead-title"
        className="w-[90vw] h-[90vh] max-w-[1650px] max-h-[960px] bg-[#111114] border border-zinc-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Header: Company Info + Large Prominent Decisor & Contact Phone */}
        <div className="px-5 py-3 border-b border-zinc-800 bg-[#09090B]/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2
                id="modal-lead-title"
                className="font-display text-base sm:text-lg font-bold tracking-tight text-zinc-100 truncate"
              >
                {draft.companyName || 'Detalhes do Lead'}
              </h2>
              <span className="text-xs font-semibold text-[#F97316] whitespace-nowrap">
                {draft.status}
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
              Criado em {formatDateBR(draft.createdAt)} · Atualizado em {formatDateBR(draft.updatedAt)} · Resp.: {draft.owner}
            </p>
          </div>

          {/* Large Eye-Catching Decisor & Contact Phone Banner */}
          <div className="w-full lg:w-auto max-w-full flex flex-wrap items-center gap-2.5 sm:gap-5 rounded-xl border border-orange-500/35 bg-[#18181B] px-3 sm:px-4 py-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-lg bg-orange-500/15 border border-orange-500/30 flex items-center justify-center shrink-0">
                <User className="h-4 w-4 text-[#F97316]" />
              </div>
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Decisor
                </span>
                <span
                  data-testid="lead-hero-decisor"
                  className="block font-display text-base sm:text-xl font-bold text-white leading-tight truncate max-w-[220px]"
                >
                  {draft.contactName.trim() || 'Não informado'}
                </span>
              </div>
            </div>

            <div className="hidden sm:block h-8 w-px bg-zinc-700" aria-hidden="true" />

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <Phone className="h-4 w-4 text-emerald-400" />
              </div>
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Telefone para Contato
                </span>
                {telHref ? (
                  <a
                    href={telHref}
                    data-testid="lead-hero-phone"
                    className="block font-mono tabular-nums text-base sm:text-xl font-bold text-[#F97316] hover:text-orange-300 leading-tight whitespace-nowrap transition-colors"
                  >
                    {draft.phone}
                  </a>
                ) : (
                  <span
                    data-testid="lead-hero-phone"
                    className="block font-mono text-base sm:text-lg font-semibold text-zinc-400 leading-tight"
                  >
                    Sem telefone
                  </span>
                )}
              </div>
            </div>

            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Chamar no WhatsApp"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <MessageCircle className="h-4 w-4" />
                <span className="hidden md:inline">WhatsApp</span>
              </a>
            )}

            {onGenerateQuote && (
              <button
                type="button"
                onClick={() => onGenerateQuote(draft)}
                data-testid="lead-generate-quote-btn"
                className="inline-flex items-center gap-1.5 rounded-lg border border-orange-500/50 bg-[#F97316] hover:bg-[#EA580C] text-white px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                <FileText className="h-4 w-4" />
                <span>Gerar Orçamento / Proposta PDF</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do lead"
            className="p-2 rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 cursor-pointer transition-colors shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Content + Pinned Footer */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden modal-scroll p-4 sm:p-5 flex flex-col lg:grid lg:grid-cols-10 gap-4 sm:gap-5">
            {/* Left Column: 40% (lg:col-span-4) - Contact Action Buttons + Next Call Return + Service Logs History */}
            <div className="shrink-0 lg:shrink lg:col-span-4 lg:h-full lg:overflow-y-auto lg:pr-2 lg:pb-6 modal-scroll flex flex-col gap-2.5 lg:min-h-0">
              <div className="rounded-xl border border-zinc-800 bg-[#09090B] p-3 flex flex-col gap-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-200 uppercase tracking-wider">
                    Registrar Contato & Evolução
                  </span>
                  <span className="font-mono tabular-nums text-xs text-orange-400 font-bold">
                    Total: {draft.callCount}
                  </span>
                </div>

                {/* 3 Clickable Contact Type Counters */}
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenContactForm('Ligação')}
                    className={`flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-2 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      activeContactType === 'Ligação'
                        ? 'bg-orange-500 text-white border-orange-400'
                        : 'bg-[#18181B] border-zinc-800 text-zinc-200 hover:bg-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <Phone className="h-3.5 w-3.5 shrink-0" />
                    <span>Ligação</span>
                    <span className="font-mono tabular-nums text-[10px] sm:text-[11px] opacity-80">
                      ({callLogsCount})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenContactForm('WhatsApp')}
                    className={`flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-2 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      activeContactType === 'WhatsApp'
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : 'bg-[#18181B] border-zinc-800 text-zinc-200 hover:bg-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>WhatsApp</span>
                    <span className="font-mono tabular-nums text-[10px] sm:text-[11px] opacity-80">
                      ({whatsappLogsCount})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenContactForm('Pessoal')}
                    className={`flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 py-2 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      activeContactType === 'Pessoal'
                        ? 'bg-amber-600 text-white border-amber-500'
                        : 'bg-[#18181B] border-zinc-800 text-zinc-200 hover:bg-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5 shrink-0" />
                    <span>Pessoal</span>
                    <span className="font-mono tabular-nums text-[10px] sm:text-[11px] opacity-80">
                      ({personalLogsCount})
                    </span>
                  </button>
                </div>
              </div>

              {/* Active Contact Input Form */}
              {activeContactType && (
                <div className="rounded-xl border border-orange-500/40 bg-[#09090B] p-3 flex flex-col gap-2 shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-orange-400">
                      Novo Registro de {activeContactType} ({activeUser})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveContactType(null);
                        setScheduleInContact(false);
                      }}
                      aria-label="Fechar registro de contato"
                      className="text-zinc-400 hover:text-zinc-100 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div>
                    <label htmlFor="contact-text" className={labelClass}>
                      Detalhes do Contato / Atendimento
                    </label>
                    <textarea
                      id="contact-text"
                      rows={2}
                      value={contactText}
                      onChange={(e) => setContactText(e.target.value)}
                      placeholder="Descreva o que foi conversado..."
                      className="w-full rounded-md border border-zinc-800 bg-[#111114] px-2.5 py-1.5 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none resize-none"
                    />
                  </div>

                  {/* Feature 2: Smart Scheduling Toggle for Ligação / WhatsApp */}
                  {(activeContactType === 'Ligação' || activeContactType === 'WhatsApp') && (
                    <div
                      className={`rounded-lg border p-2.5 transition-colors ${
                        scheduleInContact
                          ? 'border-orange-500/50 bg-orange-950/20'
                          : 'border-zinc-800 bg-[#111114]'
                      }`}
                    >
                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={scheduleInContact}
                          onChange={handleToggleScheduleInContact}
                          className="h-4 w-4 rounded border-zinc-700 bg-[#09090B] accent-[#F97316] cursor-pointer"
                        />
                        <span className="text-xs font-semibold text-zinc-100">
                          📅 Agendar Reunião nesta interação
                        </span>
                      </label>

                      {scheduleInContact && (
                        <div className="mt-2.5 flex flex-col gap-2">
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label htmlFor="contact-meeting-date" className={labelClass}>
                                Data da Reunião
                              </label>
                              <input
                                id="contact-meeting-date"
                                type="date"
                                value={contactMeetingDate}
                                onChange={(e) => setContactMeetingDate(e.target.value)}
                                className={inputClass}
                              />
                            </div>
                            <div>
                              <label htmlFor="contact-meeting-time" className={labelClass}>
                                Horário
                              </label>
                              <input
                                id="contact-meeting-time"
                                type="time"
                                value={contactMeetingTime}
                                onChange={(e) => setContactMeetingTime(e.target.value)}
                                className={inputClass}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-6 gap-1">
                            {MEETING_TIME_SHORTCUTS.map((slot) => (
                              <button
                                key={slot}
                                type="button"
                                onClick={() => setContactMeetingTime(slot)}
                                className={`px-1 py-0.5 text-center rounded text-[11px] font-mono tabular-nums border cursor-pointer ${
                                  contactMeetingTime === slot
                                    ? 'bg-[#F97316] text-white border-[#F97316]'
                                    : 'bg-[#09090B] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                                }`}
                              >
                                {slot}
                              </button>
                            ))}
                          </div>

                          <div>
                            <span className={labelClass}>Formato da Reunião</span>
                            <div className="flex flex-wrap gap-1.5">
                              {MEETING_FORMATS.map((fmt) => (
                                <button
                                  key={fmt}
                                  type="button"
                                  onClick={() => setContactMeetingFormat(fmt)}
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors ${
                                    contactMeetingFormat === fmt
                                      ? 'bg-orange-500/20 border-orange-500 text-orange-200'
                                      : 'bg-[#09090B] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                                  }`}
                                >
                                  {fmt}
                                </button>
                              ))}
                            </div>
                          </div>

                          <p className="text-[11px] text-orange-300/90">
                            Ao salvar: move para <strong>Reunião / Proposta</strong> e define modelo como <strong>Pendente</strong>.
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {!scheduleInContact && (
                    <div>
                      <label htmlFor="target-status" className={labelClass}>
                        Avançar / Marcar Etapa no Funil
                      </label>
                      <select
                        id="target-status"
                        value={targetStatus}
                        onChange={(e) => setTargetStatus(e.target.value as LeadStatus)}
                        className="w-full rounded-md border border-zinc-800 bg-[#111114] px-2.5 py-1.5 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none cursor-pointer"
                      >
                        {LEAD_STATUSES.map((st) => (
                          <option key={st} value={st} className="bg-[#18181B] text-zinc-100">
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveContactType(null);
                        setScheduleInContact(false);
                      }}
                      className="px-3 py-1.5 rounded-md border border-zinc-800 bg-[#18181B] text-xs font-medium text-zinc-300 hover:text-zinc-100 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveContactRecord}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#F97316] hover:bg-[#EA580C] text-xs font-semibold text-white cursor-pointer"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      <span>
                        {scheduleInContact ? 'Agendar e Salvar' : 'Salvar e Atualizar Funil'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Próximo Retorno (Ligação / WhatsApp) Card */}
              <div className="rounded-xl border border-blue-500/30 bg-[#09090B] p-3 flex flex-col gap-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Phone className="h-3.5 w-3.5 text-blue-400 shrink-0" />
                    <span className="text-xs font-bold text-zinc-200 uppercase tracking-wider truncate">
                      Próximo Retorno (Ligação / WhatsApp)
                    </span>
                  </div>
                  {draft.nextCallDate && (
                    <button
                      type="button"
                      onClick={() => updateDraftFields({ nextCallDate: '', nextCallTime: '', nextCallNote: '' })}
                      className="text-[11px] text-zinc-400 hover:text-red-400 underline cursor-pointer whitespace-nowrap"
                    >
                      Concluir / Limpar
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="next-call-date" className={labelClass}>
                      Data do Retorno
                    </label>
                    <input
                      id="next-call-date"
                      type="date"
                      value={draft.nextCallDate || ''}
                      onChange={(e) => updateDraftFields({ nextCallDate: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="next-call-time" className={labelClass}>
                      Horário / Turno
                    </label>
                    <input
                      id="next-call-time"
                      type="time"
                      value={draft.nextCallTime || ''}
                      onChange={(e) => updateDraftFields({ nextCallTime: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {[
                    { label: 'Amanhã', days: 1 },
                    { label: '+2d', days: 2 },
                    { label: '+5d', days: 5 },
                    { label: 'Próx. Sem.', days: 7 },
                  ].map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      onClick={() => {
                        const target = new Date();
                        target.setDate(target.getDate() + s.days);
                        updateDraftFields({ nextCallDate: getTodayIsoDate(target) });
                      }}
                      className="px-1.5 py-1 rounded border border-zinc-800 bg-[#141418] hover:border-blue-500/50 text-[11px] text-zinc-300 text-center cursor-pointer truncate"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1">
                  {[
                    { label: 'Manhã (09h)', time: '09:00' },
                    { label: 'Tarde (14h)', time: '14:00' },
                    { label: '17h', time: '17:00' },
                  ].map((p) => (
                    <button
                      key={p.time}
                      type="button"
                      onClick={() => updateDraftFields({ nextCallTime: p.time })}
                      className={`px-1.5 py-1 rounded border text-[11px] text-center cursor-pointer truncate ${
                        draft.nextCallTime === p.time
                          ? 'bg-blue-600 border-blue-500 text-white'
                          : 'border-zinc-800 bg-[#141418] text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div>
                  <label htmlFor="next-call-note" className={labelClass}>
                    Motivo / Lembrete Curto
                  </label>
                  <input
                    id="next-call-note"
                    type="text"
                    value={draft.nextCallNote || ''}
                    onChange={(e) => updateDraftFields({ nextCallNote: e.target.value })}
                    placeholder="Ex: Decisor estava em obra, retornar"
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Service Logs History */}
              <div className="grow shrink-0 rounded-xl border border-zinc-800 bg-[#09090B] p-3 flex flex-col gap-2 min-h-[220px]">
                <div className="flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <Clock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider truncate">
                      Histórico de Atendimentos
                    </h3>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isSavingToSheets && (
                      <span className="text-[11px] text-orange-400 font-medium whitespace-nowrap">
                        Salvando...
                      </span>
                    )}
                    <span className="text-xs font-mono tabular-nums text-emerald-400 font-semibold whitespace-nowrap">
                      {serviceLogs.length} {serviceLogs.length === 1 ? 'registro' : 'registros'}
                    </span>
                    {isConnected && onRefreshFromSheets && (
                      <button
                        type="button"
                        onClick={onRefreshFromSheets}
                        disabled={isSyncing || isSavingToSheets}
                        title="Atualizar histórico da planilha"
                        aria-label="Atualizar histórico da planilha"
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-[#18181B] hover:bg-zinc-800 disabled:opacity-50 px-2 py-1 text-[11px] font-medium text-zinc-300 hover:text-zinc-100 cursor-pointer transition-colors"
                      >
                        <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin text-orange-400' : ''}`} />
                        <span>Atualizar</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex-1 flex flex-col gap-2">
                  {(!draft.serviceLogs || draft.serviceLogs.length === 0) ? (
                    isCorruptedRemoteLogs ? (
                      <div className="py-6 px-3.5 text-center text-xs text-amber-200/90 border border-amber-500/35 bg-amber-500/10 rounded-lg space-y-1.5">
                        <p className="font-semibold text-amber-300">
                          Registros antigos incompatíveis na planilha
                        </p>
                        <p className="text-[11px] text-zinc-300 leading-relaxed">
                          Este lead possui registros gravados antes da correção no formato <code className="font-mono text-amber-300">[object Object]</code>. Se o outro sócio ainda vê os registros no aparelho dele, basta abrir o app atualizado lá ou clicar em <strong className="text-zinc-100">Enviar tudo agora</strong> nas Configurações para restaurá-los na planilha.
                        </p>
                      </div>
                    ) : (
                      <div className="py-10 px-3 text-center text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-lg">
                        Nenhum registro de atendimento realizado. Clique em Ligação, WhatsApp ou Pessoal acima para registrar.
                      </div>
                    )
                  ) : (
                    draft.serviceLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-lg border border-zinc-800 bg-[#18181B] p-2.5 flex flex-col gap-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 border-b border-zinc-800/80 pb-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono tabular-nums text-emerald-400 font-semibold whitespace-nowrap">
                              {log.timestamp}
                            </span>
                            {log.contactType && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`font-semibold whitespace-nowrap ${
                                    log.contactType === 'Ligação'
                                      ? 'text-orange-400'
                                      : log.contactType === 'WhatsApp'
                                        ? 'text-emerald-400'
                                        : 'text-amber-400'
                                  }`}
                                >
                                  {log.contactType}
                                </span>
                              </>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteServiceLog(log.id)}
                            aria-label={`Remover registro de ${log.timestamp}`}
                            title="Remover registro"
                            className="text-zinc-500 hover:text-red-400 cursor-pointer p-0.5 shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {log.scheduledBadge && (
                          <div className="inline-flex items-center gap-1.5 self-start rounded-md border border-orange-500/40 bg-orange-500/15 px-2 py-0.5 text-[11px] font-semibold text-orange-200">
                            {log.scheduledBadge}
                          </div>
                        )}
                        <p className="text-zinc-100 whitespace-pre-wrap leading-snug">
                          {log.content}
                        </p>
                        <div className="text-[11px] text-zinc-400">
                          {log.targetStatus && (
                            <>
                              Etapa: <span className="text-[#F97316] font-medium">{log.targetStatus}</span> ·{' '}
                            </>
                          )}
                          <span>Por {log.author}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: 60% (lg:col-span-6) */}
            <div className="shrink-0 lg:shrink lg:col-span-6 lg:h-full lg:overflow-y-auto lg:pr-2 pb-6 modal-scroll flex flex-col gap-3 lg:min-h-0">
              {/* Feature 4: Post-Meeting Quick Action Bar when status === Reunião / Proposta */}
              {draft.status === 'Reunião / Proposta' && (
                <div
                  data-testid="post-meeting-action-bar"
                  className="rounded-xl border border-emerald-500/35 bg-[#09090B] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0"
                >
                  <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-300">
                    Resultado Pós-Reunião
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handlePostMeetingOutcome('won')}
                      className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1 text-xs font-semibold text-emerald-200 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>Fechado / Ganho</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePostMeetingOutcome('proposal_sent')}
                      className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-2.5 py-1 text-xs font-semibold text-sky-200 cursor-pointer"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Proposta Enviada</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePostMeetingOutcome('reschedule')}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1 text-xs font-semibold text-amber-200 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reagendar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePostMeetingOutcome('lost')}
                      className="inline-flex items-center gap-1 rounded-md border border-red-500/35 bg-red-500/15 hover:bg-red-500/25 px-2.5 py-1 text-xs font-semibold text-red-200 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>Perdido / No-Show</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Feature 1: Highlight Card — Agendamento & Produção do Modelo */}
              <div
                data-testid="meeting-prototype-card"
                className={`rounded-xl border bg-[#09090B] p-3.5 flex flex-col gap-3 shrink-0 transition-colors ${
                  highlightSchedule
                    ? 'border-[#F97316] ring-2 ring-orange-500/30'
                    : 'border-orange-500/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-[#F97316]" />
                    <span className="text-xs font-bold text-zinc-100 uppercase tracking-wider">
                      Agendamento & Produção do Modelo
                    </span>
                  </div>
                  <span className="text-[11px] text-zinc-400 hidden sm:inline">
                    Reunião comercial + esteira do protótipo
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Coluna Esquerda — Dados da Reunião Agendada */}
                  <div className="flex flex-col gap-2.5 md:border-r md:border-zinc-800/80 md:pr-4">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-orange-400">
                      Dados da Reunião Agendada
                    </span>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label htmlFor="ed-followup" className={labelClass}>
                          Data da Reunião
                        </label>
                        <input
                          ref={meetingDateInputRef}
                          id="ed-followup"
                          type="date"
                          value={draft.nextFollowUp}
                          onChange={(e) => updateDraftFields({ nextFollowUp: e.target.value })}
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label htmlFor="ed-meeting-time" className={labelClass}>
                          Horário
                        </label>
                        <input
                          id="ed-meeting-time"
                          type="time"
                          value={draft.meetingTime || ''}
                          onChange={(e) => updateDraftFields({ meetingTime: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                    </div>

                    {/* Atalhos rápidos de horário */}
                    <div className="grid grid-cols-6 gap-1">
                      {MEETING_TIME_SHORTCUTS.map((slot) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => updateDraftFields({ meetingTime: slot })}
                          className={`px-1 py-0.5 text-center rounded text-[11px] font-mono tabular-nums border cursor-pointer transition-colors ${
                            draft.meetingTime === slot
                              ? 'bg-[#F97316] text-white border-[#F97316]'
                              : 'bg-[#18181B] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>

                    {/* Formato */}
                    <div>
                      <span className={labelClass}>Formato</span>
                      <div className="flex flex-wrap gap-1.5">
                        {MEETING_FORMATS.map((fmt) => {
                          const active = (draft.meetingFormat || 'Online / Meet') === fmt;
                          return (
                            <button
                              key={fmt}
                              type="button"
                              onClick={() => updateDraftFields({ meetingFormat: fmt })}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer transition-colors ${
                                active
                                  ? 'bg-orange-500/20 border-orange-500 text-orange-200'
                                  : 'bg-[#18181B] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              {fmt}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Link da Reunião */}
                    <div>
                      <label htmlFor="ed-meeting-url" className={labelClass}>
                        Link da Reunião (Meet / Zoom)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          id="ed-meeting-url"
                          type="text"
                          value={draft.meetingUrl || ''}
                          onChange={(e) => updateDraftFields({ meetingUrl: e.target.value })}
                          placeholder="https://meet.google.com/..."
                          className={`${inputClass} flex-1 min-w-0`}
                        />
                        <button
                          type="button"
                          onClick={() => handleCopyLink('meeting', draft.meetingUrl || '')}
                          disabled={!draft.meetingUrl?.trim()}
                          title="Copiar link da reunião"
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-[#18181B] hover:bg-zinc-800 disabled:opacity-40 px-2 py-1.5 text-[11px] font-medium text-zinc-200 cursor-pointer shrink-0"
                        >
                          {copiedField === 'meeting' ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedField === 'meeting' ? 'Copiado' : 'Copiar'}</span>
                        </button>
                        {meetingJoinUrl && (
                          <a
                            href={meetingJoinUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-[#F97316] hover:bg-[#EA580C] px-2.5 py-1.5 text-[11px] font-semibold text-white whitespace-nowrap shrink-0"
                          >
                            <Video className="h-3 w-3" />
                            <span>Entrar na Call</span>
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Botão Enviar Lembrete WhatsApp */}
                    <div className="flex flex-col gap-2">
                      {reminderWhatsappUrl ? (
                        <a
                          href={reminderWhatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid="whatsapp-reminder-btn"
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-600/20 hover:bg-emerald-600/30 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition-colors"
                        >
                          <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                          <span>Enviar Lembrete WhatsApp</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          disabled
                          title="Informe um telefone válido no lead para enviar lembrete"
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181B] px-3 py-1.5 text-xs font-medium text-zinc-500 cursor-not-allowed"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>Enviar Lembrete WhatsApp (sem telefone)</span>
                        </button>
                      )}

                      {draft.nextFollowUp && (
                        <button
                          type="button"
                          onClick={() => setIsCancellingMeeting(true)}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-500/40 bg-red-600/10 hover:bg-red-600/20 px-3 py-1.5 text-xs font-semibold text-red-300 transition-colors cursor-pointer"
                        >
                          <XCircle className="h-3.5 w-3.5 text-red-400" />
                          <span>Cancelar Reunião</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Coluna Direita — Esteira do Modelo / Protótipo */}
                  <div className="flex flex-col gap-2.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                      Esteira do Modelo / Protótipo
                    </span>

                    {/* Status de Produção do Modelo */}
                    <div>
                      <span className={labelClass}>Status de Produção do Modelo</span>
                      <div className="grid grid-cols-1 gap-1.5">
                        {(
                          [
                            {
                              value: 'pending',
                              label: '🔴 Pendente (Criar Modelo)',
                              activeClass: 'border-red-500/60 bg-red-500/15 text-red-100',
                            },
                            {
                              value: 'in_progress',
                              label: '🟡 Em Produção',
                              activeClass: 'border-amber-500/60 bg-amber-500/15 text-amber-100',
                            },
                            {
                              value: 'ready',
                              label: '🟢 Modelo Pronto para Apresentar',
                              activeClass: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-100',
                            },
                          ] as const
                        ).map((opt) => {
                          const isSelected = (draft.prototypeStatus || 'pending') === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => updateDraftFields({ prototypeStatus: opt.value })}
                              className={`text-left px-2.5 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                                isSelected
                                  ? opt.activeClass
                                  : 'border-zinc-800 bg-[#18181B] text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Link do Modelo / Protótipo (Preview) */}
                    <div>
                      <label htmlFor="ed-prototype-url" className={labelClass}>
                        Link do Modelo / Protótipo (Preview)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          id="ed-prototype-url"
                          type="text"
                          value={draft.prototypeUrl || ''}
                          onChange={(e) => updateDraftFields({ prototypeUrl: e.target.value })}
                          placeholder="https://projeto.vercel.app"
                          className={`${inputClass} flex-1 min-w-0`}
                        />
                        <button
                          type="button"
                          onClick={() => handleCopyLink('prototype', draft.prototypeUrl || '')}
                          disabled={!draft.prototypeUrl?.trim()}
                          title="Copiar link do modelo"
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-[#18181B] hover:bg-zinc-800 disabled:opacity-40 px-2 py-1.5 text-[11px] font-medium text-zinc-200 cursor-pointer shrink-0"
                        >
                          {copiedField === 'prototype' ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>{copiedField === 'prototype' ? 'Copiado' : 'Copiar Link'}</span>
                        </button>
                        {prototypePreviewUrl && (
                          <a
                            href={prototypePreviewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 whitespace-nowrap shrink-0"
                          >
                            <Layers className="h-3 w-3" />
                            <span>Abrir Preview</span>
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Checklist Rápido Pré-Call */}
                    <div>
                      <span className={labelClass}>Checklist Rápido Pré-Call</span>
                      <div className="flex flex-col gap-1.5 rounded-lg border border-zinc-800 bg-[#111114] p-2">
                        {(
                          [
                            { key: 'auditedSiteGbp', label: 'Site/GBP auditado' },
                            { key: 'adaptedToNiche', label: 'Modelo adaptado ao nicho' },
                            { key: 'testedMobile', label: 'Link testado no mobile' },
                          ] as const
                        ).map((item) => (
                          <label
                            key={item.key}
                            className="flex items-center gap-2 text-xs text-zinc-200 cursor-pointer select-none"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(checklist[item.key])}
                              onChange={(e) =>
                                updateDraftFields({
                                  prototypeChecklist: {
                                    ...checklist,
                                    [item.key]: e.target.checked,
                                  },
                                })
                              }
                              className="h-3.5 w-3.5 rounded border-zinc-700 bg-[#09090B] accent-emerald-500 cursor-pointer"
                            />
                            <span
                              className={
                                checklist[item.key] ? 'text-emerald-300 font-medium' : ''
                              }
                            >
                              {item.label}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Proposta Comercial & Contrato Card */}
              <LeadProposalContractCard
                draft={draft}
                onUpdateDraft={updateDraftFields}
                onSaveImmediate={(nextLead, toastLabel) => {
                  isNotesDirtyRef.current = false;
                  isStatusDirtyRef.current = false;
                  isDetailsDirtyRef.current = false;
                  setDraft(nextLead);
                  onSave(nextLead, toastLabel);
                }}
              />

              {/* Anotações do Lead */}
              <div className="rounded-xl border border-zinc-800 bg-[#09090B] p-3 flex flex-col gap-1.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <FileText className="h-3.5 w-3.5 text-[#F97316] shrink-0" />
                    <label htmlFor="ed-notes" className="text-xs font-bold text-zinc-200 uppercase tracking-wider whitespace-nowrap">
                      Anotações do Lead
                    </label>
                    <span className="hidden sm:inline text-[11px] text-zinc-400 truncate">
                      · Compartilhado entre sócios
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveNotes}
                    disabled={!notesDirty}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors shrink-0 ${
                      notesDirty
                        ? 'bg-[#F97316] hover:bg-[#EA580C] text-white cursor-pointer'
                        : 'bg-[#18181B] border border-zinc-800 text-zinc-400 cursor-default'
                    }`}
                  >
                    <Save className="h-3 w-3" />
                    <span>{notesDirty ? 'Salvar anotações' : 'Salvo'}</span>
                  </button>
                </div>
                <textarea
                  id="ed-notes"
                  rows={2}
                  value={draft.notes}
                  onChange={(e) => {
                    isNotesDirtyRef.current = true;
                    setDraft({ ...draft, notes: e.target.value });
                  }}
                  placeholder="Digite as anotações do lead..."
                  className="w-full rounded-md border border-zinc-800 bg-[#111114] px-2.5 py-1.5 text-xs text-zinc-100 leading-relaxed focus:border-orange-500 focus:outline-none resize-y min-h-[50px]"
                />
              </div>

              {/* Informações Cadastrais + Multi-Select Diagnostic Tags */}
              <div className="rounded-xl border border-zinc-800 bg-[#09090B] p-3 flex flex-col gap-2.5 shrink-0">
                <span className="text-xs font-bold text-zinc-200 uppercase tracking-wider">
                  Informações Cadastrais & Diagnóstico
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  <div className="lg:col-span-2">
                    <label htmlFor="ed-company" className={labelClass}>
                      Nome da Empresa <span className="text-red-400">*</span>
                    </label>
                    <input
                      id="ed-company"
                      type="text"
                      required
                      value={draft.companyName}
                      onChange={(e) => updateDraftFields({ companyName: e.target.value })}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="ed-status" className={labelClass}>
                      Etapa do Funil
                    </label>
                    <select
                      id="ed-status"
                      value={draft.status}
                      onChange={(e) => {
                        isStatusDirtyRef.current = true;
                        updateDraftFields({ status: e.target.value as LeadStatus });
                      }}
                      className={inputClass}
                    >
                      {LEAD_STATUSES.map((st) => (
                        <option key={st} value={st} className="bg-[#18181B] text-zinc-100">
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="ed-owner" className={labelClass}>
                      Sócio Responsável
                    </label>
                    <select
                      id="ed-owner"
                      value={draft.owner}
                      onChange={(e) => updateDraftFields({ owner: e.target.value })}
                      className={inputClass}
                    >
                      {Array.from(new Set([...teamMembers, draft.owner])).map((member) => (
                        <option key={member} value={member} className="bg-[#18181B] text-zinc-100">
                          {member}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="ed-contact" className={labelClass}>
                      Nome do Decisor
                    </label>
                    <input
                      id="ed-contact"
                      type="text"
                      value={draft.contactName}
                      onChange={(e) => updateDraftFields({ contactName: e.target.value })}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="ed-phone" className={labelClass}>
                      Telefone / WhatsApp
                    </label>
                    <input
                      id="ed-phone"
                      type="text"
                      value={draft.phone}
                      onChange={(e) => updateDraftFields({ phone: e.target.value })}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="ed-niche" className={labelClass}>
                      Nicho / Segmento
                    </label>
                    <input
                      id="ed-niche"
                      type="text"
                      value={draft.niche}
                      onChange={(e) => updateDraftFields({ niche: e.target.value })}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="ed-value" className={labelClass}>
                      Valor Estimado (R$)
                    </label>
                    <input
                      id="ed-value"
                      type="number"
                      min="0"
                      step="100"
                      value={draft.estimatedValue}
                      onChange={(e) =>
                        updateDraftFields({
                          estimatedValue: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-md border border-zinc-800 bg-[#09090B] px-2.5 py-1.5 text-xs font-mono tabular-nums text-zinc-100 focus:border-orange-500 focus:outline-none"
                    />
                  </div>

                  {/* Feature 4: Multi-select Diagnostic Tags + Free-text Compatibility */}
                  <div className="sm:col-span-2 lg:col-span-4 flex flex-col gap-1.5">
                    <label htmlFor="ed-site" className={labelClass}>
                      Diagnóstico presença atual
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {DIAGNOSTIC_TAGS.map((tag) => {
                        const isSelected = parsedDiagnostic.selectedTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() =>
                              updateDraftFields({
                                websiteOrSocial: toggleDiagnosticTag(draft.websiteOrSocial, tag),
                              })
                            }
                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-orange-500/20 border-orange-500 text-orange-200'
                                : 'bg-[#18181B] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                            }`}
                          >
                            {isSelected ? `✓ ${tag}` : tag}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      id="ed-site"
                      type="text"
                      value={parsedDiagnostic.customText}
                      onChange={(e) =>
                        updateDraftFields({
                          websiteOrSocial: composeDiagnosticValue(
                            parsedDiagnostic.selectedTags,
                            e.target.value
                          ),
                        })
                      }
                      placeholder="Observação livre de diagnóstico (ex: SITE, GBP, Instagram desatualizado)..."
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>

              {/* Presença Digital & Links */}
              <div className="rounded-xl border border-zinc-800 bg-[#09090B] p-3 flex flex-col gap-2 shrink-0">
                <span className="text-xs font-bold text-zinc-200 uppercase tracking-wider">
                  Presença Digital & Links
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <label htmlFor="ed-url-site" className="text-[11px] font-medium text-zinc-300 truncate">
                        URL do Site
                      </label>
                      {renderLinkButton(draft.websiteUrl, 'Site')}
                    </div>
                    <input
                      id="ed-url-site"
                      type="text"
                      value={draft.websiteUrl}
                      onChange={(e) => updateDraftFields({ websiteUrl: e.target.value })}
                      placeholder="https://empresa.com.br"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <label htmlFor="ed-url-gmn" className="text-[11px] font-medium text-zinc-300 truncate">
                        Google Meu Negócio
                      </label>
                      {renderLinkButton(draft.googleBusinessUrl, 'Google Meu Negócio')}
                    </div>
                    <input
                      id="ed-url-gmn"
                      type="text"
                      value={draft.googleBusinessUrl}
                      onChange={(e) => updateDraftFields({ googleBusinessUrl: e.target.value })}
                      placeholder="https://maps.google.com/..."
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <label htmlFor="ed-url-instagram" className="text-[11px] font-medium text-zinc-300 truncate">
                        Instagram
                      </label>
                      {renderLinkButton(draft.instagramUrl, 'Instagram')}
                    </div>
                    <input
                      id="ed-url-instagram"
                      type="text"
                      value={draft.instagramUrl}
                      onChange={(e) => updateDraftFields({ instagramUrl: e.target.value })}
                      placeholder="https://instagram.com/perfil"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <label htmlFor="ed-url-facebook" className="text-[11px] font-medium text-zinc-300 truncate">
                        Facebook
                      </label>
                      {renderLinkButton(draft.facebookUrl, 'Facebook')}
                    </div>
                    <input
                      id="ed-url-facebook"
                      type="text"
                      value={draft.facebookUrl}
                      onChange={(e) => updateDraftFields({ facebookUrl: e.target.value })}
                      placeholder="https://facebook.com/pagina"
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-2">
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <label htmlFor="ed-url-other" className="text-[11px] font-medium text-zinc-300 truncate">
                        Outras mídias
                      </label>
                      {renderLinkButton(draft.otherSocialUrl, 'Outras mídias')}
                    </div>
                    <input
                      id="ed-url-other"
                      type="text"
                      value={draft.otherSocialUrl}
                      onChange={(e) => updateDraftFields({ otherSocialUrl: e.target.value })}
                      placeholder="LinkedIn, TikTok, YouTube..."
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Pinned Footer Actions */}
          <div className="shrink-0 px-5 py-3 border-t border-zinc-800 bg-[#09090B] flex items-center justify-between gap-3">
            {!confirmingDelete ? (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Excluir lead</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onDelete(draft.id);
                    onClose();
                  }}
                  className="rounded-lg bg-red-600 hover:bg-red-500 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirmar exclusão
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer px-2"
                >
                  Cancelar
                </button>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded-lg border border-zinc-800 bg-[#18181B] text-xs font-medium text-zinc-300 hover:text-zinc-100 cursor-pointer transition-colors"
              >
                Fechar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-5 py-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-xs font-semibold text-white cursor-pointer shadow-md transition-colors"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Salvar alterações</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {isCancellingMeeting && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-[#111114] p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <XCircle className="h-4 w-4 text-red-400" />
                <span>Cancelar Reunião — {draft.companyName}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsCancellingMeeting(false)}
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
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full rounded-md border border-zinc-800 bg-[#09090B] px-3 py-2 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none cursor-pointer"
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
                  value={cancelTargetStatus}
                  onChange={(e) => setCancelTargetStatus(e.target.value as LeadStatus)}
                  className="w-full rounded-md border border-zinc-800 bg-[#09090B] px-3 py-2 text-xs text-zinc-100 focus:border-orange-500 focus:outline-none cursor-pointer"
                >
                  <option value="Interesse / Conversa">Interesse / Conversa</option>
                  <option value="Perdido">Perdido</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => setIsCancellingMeeting(false)}
                className="px-3 py-1.5 rounded-lg border border-zinc-800 bg-[#18181B] text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelMeeting}
                className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white shadow-md cursor-pointer"
              >
                Confirmar Cancelamento
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
