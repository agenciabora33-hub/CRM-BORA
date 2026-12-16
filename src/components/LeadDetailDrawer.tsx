import { Component, ErrorInfo, ReactNode, useEffect, useRef, useState } from 'react';
import {
  Building2,
  Calendar,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Globe,
  Instagram,
  Layers,
  Link2,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  PhoneOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Share2,
  Sparkles,
  Trash2,
  Unlock,
  User,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import {
  CustomLeadLink,
  LEAD_STATUSES,
  Lead,
  LeadStatus,
  MeetingFormat,
  PrototypeChecklist,
  ServiceLog,
} from '../types/crm';
import {
  buildMeetingReminderWhatsAppUrl,
  buildQuickNoAnswerOutcome,
  buildQuickNotInterestedOutcome,
  buildQuickPositiveInterestOutcome,
  buildWhatsAppUrl,
  composeDiagnosticValue,
  computeLeadInteractionStats,
  DEFAULT_PROTOTYPE_CHECKLIST,
  DIAGNOSTIC_TAGS,
  formatCurrentTimestampBR,
  formatDateBR,
  generateUuid,
  getTodayIsoDate,
  MEETING_FORMATS,
  MEETING_TIME_SHORTCUTS,
  normalizeDiagnosticDisplay,
  normalizeExternalUrl,
  normalizeLead,
  normalizeMeetingFormat,
  parseDiagnosticValue,
  shouldUnlockMeetingAndProposal,
  toggleDiagnosticTag,
} from '../utils/crmLogic';
import { formatCpfCnpjMask } from '../utils/proposalLogic';
import { LeadProposalContractCard } from './LeadProposalContractCard';

import type { SheetsSaveStatus } from '../hooks/useCrmStore';

interface LeadDetailDrawerProps {
  lead: Lead | null;
  teamMembers: [string, string];
  activeUser: string;
  logoUrl?: string;
  companyName?: string;
  isConnected?: boolean;
  isSyncing?: boolean;
  isSavingToSheets?: boolean;
  sheetsSaveStatus?: SheetsSaveStatus;
  isCorruptedRemoteLogs?: boolean;
  onRefreshFromSheets?: () => void;
  onClose: () => void;
  onSave: (updated: Lead, toastLabel?: string) => void;
  onDelete: (leadId: string) => void;
  onGenerateQuote?: (lead: Lead) => void;
}

type ContactChannel = 'Ligação' | 'WhatsApp' | 'Pessoal';

type BuiltinLinkKey =
  | 'websiteUrl'
  | 'googleBusinessUrl'
  | 'instagramUrl'
  | 'facebookUrl'
  | 'otherSocialUrl';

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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 dark:bg-black/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-red-300 dark:border-red-500/40 bg-white dark:bg-[#15151B] p-6 shadow-2xl flex flex-col gap-4 text-center">
            <h3 className="font-display text-lg font-bold text-red-600 dark:text-red-400">
              Ops! Ocorreu um erro ao carregar o lead
            </h3>
            <p className="text-xs text-slate-600 dark:text-[#E4E4E7]">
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

const LOST_REASON_PRESETS = [
  'Já tem fornecedor / agência',
  'Sem orçamento no momento',
  'Não vê necessidade agora',
  'Telefone incorreto / não existe',
] as const;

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
  logoUrl = '',
  companyName = 'Bora Digital Strategy',
  isConnected = false,
  isSyncing = false,
  isSavingToSheets = false,
  sheetsSaveStatus = 'idle',
  isCorruptedRemoteLogs = false,
  onRefreshFromSheets,
  onClose,
  onSave,
  onDelete,
  onGenerateQuote,
}: LeadDetailDrawerProps) {
  // All hooks MUST remain unconditional at the top (never after an early return)
  const [draft, setDraft] = useState<Lead | null>(() => (lead ? hydrateDraftDefaults(lead) : null));
  const [selectedChannel, setSelectedChannel] = useState<ContactChannel>('Ligação');
  const [interactionText, setInteractionText] = useState('');
  const [targetStatus, setTargetStatus] = useState<LeadStatus>(lead?.status || 'Para Prospectar');
  const [manuallyUnlocked, setManuallyUnlocked] = useState(false);

  // Quick-action UI states
  const [isPromptingLostReason, setIsPromptingLostReason] = useState(false);
  const [lostReasonInput, setLostReasonInput] = useState('');
  const [highlightFollowUpCard, setHighlightFollowUpCard] = useState(false);
  const [highlightSchedule, setHighlightSchedule] = useState(false);

  // Header inline decisor editor
  const [isEditingHeroDecisor, setIsEditingHeroDecisor] = useState(false);

  // Briefing / Diagnostic unified inline editor inside Block 5
  const [isEditingBriefing, setIsEditingBriefing] = useState(false);

  // Right column quick-links inline editor & custom link creator
  const [editingBuiltinLink, setEditingBuiltinLink] = useState<BuiltinLinkKey | null>(null);
  const [builtinLinkInput, setBuiltinLinkInput] = useState('');
  const [editingCustomLinkId, setEditingCustomLinkId] = useState<string | null>(null);
  const [editingCustomLabel, setEditingCustomLabel] = useState('');
  const [editingCustomUrl, setEditingCustomUrl] = useState('');
  const [isAddingCustomLink, setIsAddingCustomLink] = useState(false);
  const [newCustomLabel, setNewCustomLabel] = useState('');
  const [newCustomUrl, setNewCustomUrl] = useState('');

  const [copiedField, setCopiedField] = useState<'meeting' | 'prototype' | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isCancellingMeeting, setIsCancellingMeeting] = useState(false);
  const [cancelReason, setCancelReason] = useState('Cliente desmarcou');
  const [cancelTargetStatus, setCancelTargetStatus] = useState<LeadStatus>('Interesse / Conversa');

  const lastLeadIdRef = useRef<string | null>(null);
  const isNotesDirtyRef = useRef(false);
  const isBriefingDirtyRef = useRef(false);
  const isStatusDirtyRef = useRef(false);
  const isDetailsDirtyRef = useRef(false);
  const nextCallDateInputRef = useRef<HTMLInputElement | null>(null);
  const meetingDateInputRef = useRef<HTMLInputElement | null>(null);
  const heroDecisorInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!lead) {
      lastLeadIdRef.current = null;
      isNotesDirtyRef.current = false;
      isBriefingDirtyRef.current = false;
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
      isBriefingDirtyRef.current = false;
      isStatusDirtyRef.current = false;
      isDetailsDirtyRef.current = false;
      setDraft(hydrated);
      setSelectedChannel('Ligação');
      setInteractionText('');
      setTargetStatus(lead.status);
      setManuallyUnlocked(false);
      setIsPromptingLostReason(false);
      setLostReasonInput('');
      setHighlightFollowUpCard(false);
      setHighlightSchedule(false);
      setIsEditingHeroDecisor(false);
      setIsEditingBriefing(false);
      setEditingBuiltinLink(null);
      setEditingCustomLinkId(null);
      setIsAddingCustomLink(false);
      setNewCustomLabel('');
      setNewCustomUrl('');
      setConfirmingDelete(false);
      setCopiedField(null);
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
      if (
        isDetailsDirtyRef.current ||
        isNotesDirtyRef.current ||
        isBriefingDirtyRef.current ||
        isStatusDirtyRef.current
      ) {
        return {
          ...prev,
          serviceLogs: hydrated.serviceLogs,
          callCount: hydrated.callCount,
          updatedAt: hydrated.updatedAt,
          notes: isNotesDirtyRef.current ? prev.notes : hydrated.notes,
          websiteOrSocial: isBriefingDirtyRef.current
            ? prev.websiteOrSocial
            : hydrated.websiteOrSocial,
          status: isStatusDirtyRef.current ? prev.status : hydrated.status,
        };
      }
      return {
        ...hydrated,
        notes: isNotesDirtyRef.current ? prev.notes : hydrated.notes,
        websiteOrSocial: isBriefingDirtyRef.current
          ? prev.websiteOrSocial
          : hydrated.websiteOrSocial,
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

  useEffect(() => {
    if (isEditingHeroDecisor) {
      heroDecisorInputRef.current?.focus();
      heroDecisorInputRef.current?.select();
    }
  }, [isEditingHeroDecisor]);

  if (!lead || !draft) return null;

  const serviceLogs = Array.isArray(draft.serviceLogs) ? draft.serviceLogs : [];
  const interactionStats = computeLeadInteractionStats(draft);

  const whatsappUrl = buildWhatsAppUrl(draft.phone);
  const reminderWhatsappUrl = buildMeetingReminderWhatsAppUrl(draft);
  const meetingJoinUrl = normalizeExternalUrl(draft.meetingUrl || '');
  const prototypePreviewUrl = normalizeExternalUrl(draft.prototypeUrl || '');
  const checklist: PrototypeChecklist = draft.prototypeChecklist || { ...DEFAULT_PROTOTYPE_CHECKLIST };
  const parsedDiagnostic = parseDiagnosticValue(draft.websiteOrSocial);
  const diagnosticDisplay = normalizeDiagnosticDisplay(draft.websiteOrSocial);
  const isMeetingProposalUnlocked = shouldUnlockMeetingAndProposal(draft, manuallyUnlocked);
  const customLinks: CustomLeadLink[] = Array.isArray(draft.customLinks) ? draft.customLinks : [];

  const updateDraftFields = (patch: Partial<Lead>) => {
    isDetailsDirtyRef.current = true;
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const commitImmediateUpdate = (nextDraft: Lead, toastLabel: string) => {
    isNotesDirtyRef.current = false;
    isBriefingDirtyRef.current = false;
    isStatusDirtyRef.current = false;
    isDetailsDirtyRef.current = false;
    setDraft(nextDraft);
    setTargetStatus(nextDraft.status);
    onSave(nextDraft, toastLabel);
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

  // Block 1 — Quick Outcomes
  const handleQuickNoAnswer = () => {
    const nextDraft = buildQuickNoAnswerOutcome(draft, selectedChannel, activeUser);
    commitImmediateUpdate(
      nextDraft,
      'Tentativa registrada e Próximo Retorno sugerido para +2 dias.'
    );
  };

  const handleQuickCallLater = () => {
    setHighlightFollowUpCard(true);
    nextCallDateInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      nextCallDateInputRef.current?.focus();
    }, 120);
    window.setTimeout(() => setHighlightFollowUpCard(false), 2000);
  };

  const handleQuickPositiveInterest = () => {
    const baseNext = buildQuickPositiveInterestOutcome(draft, selectedChannel, activeUser);
    const nextDraft: Lead = {
      ...baseNext,
      followUpOwner: draft.followUpOwner?.trim() || activeUser || baseNext.owner,
    };
    setManuallyUnlocked(true);
    setIsPromptingLostReason(false);
    commitImmediateUpdate(
      nextDraft,
      nextDraft.status === 'Agendados'
        ? 'Interesse registrado! Lead movido para Agendados e reunião/proposta destravadas.'
        : 'Interesse registrado no histórico!'
    );
    window.setTimeout(() => {
      meetingDateInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      meetingDateInputRef.current?.focus();
      setHighlightSchedule(true);
      window.setTimeout(() => setHighlightSchedule(false), 1800);
    }, 100);
  };

  const handleConfirmNotInterested = () => {
    const nextDraft = buildQuickNotInterestedOutcome(
      draft,
      selectedChannel,
      activeUser,
      lostReasonInput
    );
    setIsPromptingLostReason(false);
    setLostReasonInput('');
    commitImmediateUpdate(nextDraft, 'Lead marcado como Perdido com motivo registrado.');
  };

  const handleRegisterInteraction = () => {
    const cleanText = interactionText.trim();
    if (!cleanText) return;
    const operator = activeUser || draft.owner || 'Cláudio';
    const hasScheduledFollowUp = Boolean(
      draft.nextCallDate?.trim() || draft.nextCallTime?.trim() || draft.nextFollowUp?.trim()
    );
    const resolvedFollowUpOwner = hasScheduledFollowUp
      ? draft.followUpOwner?.trim() || operator
      : draft.followUpOwner || '';
    const newLog: ServiceLog = {
      id: generateUuid(),
      timestamp: formatCurrentTimestampBR(),
      author: operator,
      contactType: selectedChannel,
      targetStatus,
      content: cleanText,
    };
    const nextLogs = [newLog, ...serviceLogs];
    const nextDraft: Lead = {
      ...draft,
      status: targetStatus,
      followUpOwner: resolvedFollowUpOwner,
      updatedAt: new Date().toISOString(),
      callCount: nextLogs.length,
      serviceLogs: nextLogs,
    };
    setInteractionText('');
    commitImmediateUpdate(nextDraft, 'Interação salva no histórico!');
  };

  const handleDeleteServiceLog = (logId: string) => {
    const nextLogs = serviceLogs.filter((l) => l.id !== logId);
    const nextDraft: Lead = {
      ...draft,
      callCount: nextLogs.length,
      serviceLogs: nextLogs,
    };
    commitImmediateUpdate(nextDraft, 'Registro de atendimento removido.');
  };

  const handleSaveBriefing = () => {
    commitImmediateUpdate({ ...draft }, 'Diagnóstico & Briefing inicial salvos!');
    setIsEditingBriefing(false);
  };

  const handleConfirmCancelMeeting = () => {
    const reasonText = cancelReason.trim() || 'Cliente desmarcou';
    const newLog: ServiceLog = {
      id: generateUuid(),
      timestamp: formatCurrentTimestampBR(),
      author: activeUser || draft.owner,
      contactType: 'Pessoal',
      targetStatus: cancelTargetStatus,
      content: `❌ Reunião cancelada (Motivo: ${reasonText})`,
    };
    const nextLogs = [newLog, ...serviceLogs];
    const nextDraft: Lead = {
      ...draft,
      status: cancelTargetStatus,
      nextFollowUp: '',
      meetingTime: '',
      meetingFormat: 'Online / Meet',
      meetingUrl: '',
      prototypeStatus: 'pending',
      callCount: nextLogs.length,
      serviceLogs: nextLogs,
    };
    setIsCancellingMeeting(false);
    commitImmediateUpdate(nextDraft, 'Reunião cancelada com sucesso!');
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
          : 'Proposta Enviada';

    const newLog: ServiceLog = {
      id: generateUuid(),
      timestamp: formatCurrentTimestampBR(),
      author: activeUser || draft.owner,
      contactType: 'Pessoal',
      targetStatus: nextStatus,
      content: logContent,
    };

    const nextLogs = [newLog, ...serviceLogs];
    const nextDraft: Lead = {
      ...draft,
      status: nextStatus,
      ...(outcome === 'won' || outcome === 'lost'
        ? { nextFollowUp: '', meetingTime: '' }
        : {}),
      callCount: nextLogs.length,
      serviceLogs: nextLogs,
    };

    commitImmediateUpdate(
      nextDraft,
      outcome === 'won'
        ? 'Parabéns! Venda fechada e salva no funil!'
        : outcome === 'lost'
          ? 'Lead movido para Perdido.'
          : 'Envio de proposta registrado no histórico!'
    );
  };

  // Right column — Quick Digital Presence link helpers
  const builtinLinks: Array<{
    key: BuiltinLinkKey;
    label: string;
    placeholder: string;
    icon: ReactNode;
    alwaysShow: boolean;
  }> = [
    {
      key: 'websiteUrl',
      label: 'Site Atual',
      placeholder: 'https://empresa.com.br',
      icon: <Globe className="h-3.5 w-3.5 text-sky-400 shrink-0" />,
      alwaysShow: true,
    },
    {
      key: 'googleBusinessUrl',
      label: 'Google Meu Negócio',
      placeholder: 'https://maps.google.com/...',
      icon: <MapPin className="h-3.5 w-3.5 text-orange-400 shrink-0" />,
      alwaysShow: true,
    },
    {
      key: 'instagramUrl',
      label: 'Instagram',
      placeholder: 'https://instagram.com/perfil',
      icon: <Instagram className="h-3.5 w-3.5 text-pink-400 shrink-0" />,
      alwaysShow: true,
    },
    {
      key: 'facebookUrl',
      label: 'Facebook',
      placeholder: 'https://facebook.com/pagina',
      icon: <Share2 className="h-3.5 w-3.5 text-blue-400 shrink-0" />,
      alwaysShow: true,
    },
    {
      key: 'otherSocialUrl',
      label: 'Outro Link',
      placeholder: 'https://...',
      icon: <Link2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />,
      alwaysShow: Boolean(draft.otherSocialUrl?.trim()),
    },
  ];

  const handleOpenBuiltinEditor = (key: BuiltinLinkKey) => {
    setIsAddingCustomLink(false);
    setEditingCustomLinkId(null);
    setEditingBuiltinLink(key);
    setBuiltinLinkInput(draft[key] || '');
  };

  const handleSaveBuiltinLink = () => {
    if (!editingBuiltinLink) return;
    const trimmed = builtinLinkInput.trim();
    updateDraftFields({ [editingBuiltinLink]: trimmed } as Partial<Lead>);
    setEditingBuiltinLink(null);
    setBuiltinLinkInput('');
  };

  const handleStartAddCustomLink = () => {
    setEditingBuiltinLink(null);
    setEditingCustomLinkId(null);
    setIsAddingCustomLink(true);
    setNewCustomLabel('');
    setNewCustomUrl('');
  };

  const handleSaveNewCustomLink = () => {
    const cleanUrl = newCustomUrl.trim();
    if (!cleanUrl) return;
    const cleanLabel = newCustomLabel.trim() || 'Link';
    const nextLinks: CustomLeadLink[] = [
      ...customLinks,
      { id: generateUuid(), label: cleanLabel, url: cleanUrl },
    ];
    updateDraftFields({ customLinks: nextLinks });
    setIsAddingCustomLink(false);
    setNewCustomLabel('');
    setNewCustomUrl('');
  };

  const handleOpenEditCustomLink = (item: CustomLeadLink) => {
    setEditingBuiltinLink(null);
    setIsAddingCustomLink(false);
    setEditingCustomLinkId(item.id);
    setEditingCustomLabel(item.label);
    setEditingCustomUrl(item.url);
  };

  const handleSaveEditedCustomLink = () => {
    if (!editingCustomLinkId) return;
    const cleanUrl = editingCustomUrl.trim();
    const cleanLabel = editingCustomLabel.trim() || 'Link';
    const nextLinks = cleanUrl
      ? customLinks.map((c) =>
          c.id === editingCustomLinkId ? { ...c, label: cleanLabel, url: cleanUrl } : c
        )
      : customLinks.filter((c) => c.id !== editingCustomLinkId);
    updateDraftFields({ customLinks: nextLinks });
    setEditingCustomLinkId(null);
  };

  const handleRemoveCustomLink = (id: string) => {
    updateDraftFields({ customLinks: customLinks.filter((c) => c.id !== id) });
    if (editingCustomLinkId === id) {
      setEditingCustomLinkId(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.companyName.trim()) return;

    const operator = activeUser || draft.owner || 'Cláudio';
    const hasScheduledFollowUp = Boolean(
      draft.nextCallDate?.trim() || draft.nextCallTime?.trim() || draft.nextFollowUp?.trim()
    );
    const baseDraft: Lead = {
      ...draft,
      followUpOwner: hasScheduledFollowUp
        ? draft.followUpOwner?.trim() || operator
        : draft.followUpOwner || '',
      updatedAt: new Date().toISOString(),
    };

    const cleanInteraction = interactionText.trim();
    const finalDraft: Lead = cleanInteraction
      ? (() => {
          const nextLogs: ServiceLog[] = [
            {
              id: generateUuid(),
              timestamp: formatCurrentTimestampBR(),
              author: operator,
              contactType: selectedChannel,
              targetStatus,
              content: cleanInteraction,
            },
            ...serviceLogs,
          ];
          return {
            ...baseDraft,
            status: targetStatus,
            callCount: nextLogs.length,
            serviceLogs: nextLogs,
          };
        })()
      : baseDraft;

    isNotesDirtyRef.current = false;
    isBriefingDirtyRef.current = false;
    isStatusDirtyRef.current = false;
    isDetailsDirtyRef.current = false;
    onSave(finalDraft, 'Alterações salvas!');
    onClose();
  };

  // High-contrast styling tokens (Light & Dark modes)
  const cardClass =
    'rounded-xl border border-slate-200 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] shadow-xs dark:shadow-none p-4 flex flex-col gap-3 shrink-0 transition-colors';
  const inputClass =
    'w-full rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:border-[#F97316] focus:outline-none';
  const labelClass = 'block text-xs font-semibold text-slate-800 dark:text-white mb-1 truncate';
  const telHref = draft.phone ? `tel:${draft.phone.replace(/[^\d+]/g, '')}` : null;
  const addressFilled = Boolean(draft.clientAddress?.trim());

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-lead-title"
      data-testid="lead-detail-fullscreen-modal"
      className="fixed inset-0 w-screen h-screen z-50 flex flex-col bg-[#F4F5F7] dark:bg-[#070709] text-slate-900 dark:text-white overflow-hidden transition-colors duration-200"
    >
      {/* Fixed Compact Top Bar (64px) */}
      <header className="min-h-[64px] shrink-0 px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-[#2E2E38] bg-white dark:bg-[#0D0D12] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
        {/* Left: Company Name + Stage Badge + Responsible Partner (+ mobile close btn) */}
        <div className="flex items-start justify-between gap-2.5 min-w-0 lg:max-w-[42%]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-slate-100 dark:bg-[#15151B] border border-slate-200 dark:border-[#2E2E38] flex items-center justify-center shrink-0">
              <Building2 className="h-4 w-4 text-[#F97316]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="modal-lead-title"
                  className="font-display text-base sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate"
                >
                  {draft.companyName || 'Detalhes do Lead'}
                </h2>
                <span className="inline-flex items-center rounded-md border border-orange-300 dark:border-[#F97316]/50 bg-orange-50 dark:bg-orange-500/15 px-2 py-0.5 text-[11px] font-bold text-orange-700 dark:text-orange-300 whitespace-nowrap shrink-0">
                  {draft.status}
                </span>
              </div>
              <div className="text-xs text-slate-600 dark:text-[#E4E4E7] flex items-center gap-2 truncate">
                <span>
                  Responsável: <strong className="text-slate-900 dark:text-white">{draft.owner}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">Atualizado em {formatDateBR(draft.updatedAt)}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do lead"
            className="lg:hidden inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#15151B] hover:border-slate-400 dark:hover:border-zinc-500 p-2 text-slate-700 dark:text-white cursor-pointer transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Center/Right: Decisor (inline editable) + Highlighted Phone + Green WhatsApp Button */}
        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 sm:gap-5">
          {/* Inline Editable Decisor */}
          <div className="flex items-center gap-2 min-w-0">
            <User className="h-4 w-4 text-[#F97316] shrink-0" />
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#E4E4E7]">
                Decisor
              </span>
              {isEditingHeroDecisor ? (
                <div className="flex items-center gap-1">
                  <input
                    ref={heroDecisorInputRef}
                    type="text"
                    value={draft.contactName}
                    onChange={(e) => updateDraftFields({ contactName: e.target.value })}
                    onBlur={() => setIsEditingHeroDecisor(false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setIsEditingHeroDecisor(false);
                      }
                    }}
                    placeholder="Nome do decisor..."
                    className="w-44 rounded-md border border-[#F97316] bg-white dark:bg-[#15151B] px-2 py-0.5 text-sm font-bold text-slate-900 dark:text-white focus:outline-none"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsEditingHeroDecisor(true)}
                  title="Clique para editar o nome do decisor"
                  data-testid="lead-hero-decisor"
                  className="group inline-flex items-center gap-1.5 text-left font-display text-sm sm:text-lg font-bold text-slate-900 dark:text-white hover:text-orange-600 dark:hover:text-orange-300 transition-colors cursor-pointer truncate max-w-[200px] sm:max-w-[220px]"
                >
                  <span className="truncate">{draft.contactName.trim() || 'Não informado'}</span>
                  <Pencil className="h-3 w-3 text-slate-500 dark:text-[#E4E4E7] opacity-70 group-hover:opacity-100 shrink-0" />
                </button>
              )}
            </div>
          </div>

          <div className="hidden sm:block h-7 w-px bg-slate-200 dark:bg-[#2E2E38]" aria-hidden="true" />

          {/* Prominent Phone */}
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#E4E4E7]">
                Telefone
              </span>
              {telHref ? (
                <a
                  href={telHref}
                  data-testid="lead-hero-phone"
                  className="block font-mono tabular-nums text-base sm:text-lg font-bold text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 leading-tight whitespace-nowrap transition-colors"
                >
                  {draft.phone}
                </a>
              ) : (
                <span
                  data-testid="lead-hero-phone"
                  className="block font-mono text-sm font-semibold text-slate-500 dark:text-[#E4E4E7] leading-tight"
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
              data-testid="lead-header-whatsapp-btn"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
            >
              <MessageCircle className="h-4 w-4" />
              <span>WhatsApp</span>
            </a>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do lead"
            data-testid="lead-modal-close-btn"
            className="hidden lg:inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#15151B] hover:border-slate-400 dark:hover:border-zinc-500 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white cursor-pointer transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
            <span>Fechar</span>
          </button>
        </div>
      </header>

      {/* Main Form + Split 50/50 Body + Fixed Footer */}
      <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-[#2E2E38] overflow-y-auto lg:overflow-hidden">
          {/* LEFT COLUMN (50%): MOTOR DE PROSPEÇÃO, REUNIÃO E VENDAS */}
          <div
            data-testid="lead-modal-left-col"
            className="lg:h-full lg:overflow-y-auto modal-scroll p-5 sm:p-6 space-y-5"
          >
            {/* BLOCO 1 (Sempre Visível): CONTATO & EVOLUÇÃO RÁPIDA */}
            <section
              data-testid="block-quick-contact"
              className={cardClass}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Phone className="h-4 w-4 text-[#F97316] shrink-0" />
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider truncate">
                    Contato & Evolução Rápida
                  </h3>
                </div>
                <span
                  data-testid="interaction-total-count"
                  className="font-mono tabular-nums text-xs font-bold text-orange-600 dark:text-orange-400 whitespace-nowrap"
                >
                  Total: {interactionStats.total}
                </span>
              </div>

              {/* Channel Selector */}
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    {
                      channel: 'Ligação' as const,
                      icon: <Phone className="h-3.5 w-3.5 shrink-0" />,
                      count: interactionStats.callCount,
                      activeStyle: 'bg-[#F97316] border-[#F97316] text-white',
                    },
                    {
                      channel: 'WhatsApp' as const,
                      icon: <MessageCircle className="h-3.5 w-3.5 shrink-0" />,
                      count: interactionStats.whatsappCount,
                      activeStyle: 'bg-emerald-600 border-emerald-500 text-white',
                    },
                    {
                      channel: 'Pessoal' as const,
                      icon: <Users className="h-3.5 w-3.5 shrink-0" />,
                      count: interactionStats.personalCount,
                      activeStyle: 'bg-amber-600 border-amber-500 text-white',
                    },
                  ]
                ).map((item) => {
                  const active = selectedChannel === item.channel;
                  return (
                    <button
                      key={item.channel}
                      type="button"
                      onClick={() => setSelectedChannel(item.channel)}
                      className={`flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-2 rounded-lg border text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap min-w-0 ${
                        active
                          ? item.activeStyle
                          : 'bg-slate-50 dark:bg-[#0D0D12] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-white hover:border-slate-400 dark:hover:border-zinc-500'
                      }`}
                    >
                      {item.icon}
                      <span className="truncate">{item.channel === 'Pessoal' ? 'Presencial' : item.channel}</span>
                      <span className="font-mono tabular-nums text-[10px] sm:text-[11px] opacity-90 shrink-0">
                        ({item.count})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 1-Click Quick Outcome Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="quick-outcome-no-answer"
                  onClick={handleQuickNoAnswer}
                  className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] hover:border-amber-500/70 px-3 py-2.5 text-xs font-semibold text-slate-800 dark:text-white transition-colors cursor-pointer"
                >
                  <PhoneOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>Não atendeu (+2d)</span>
                </button>

                <button
                  type="button"
                  data-testid="quick-outcome-call-later"
                  onClick={handleQuickCallLater}
                  className="flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] hover:border-sky-500/70 px-3 py-2.5 text-xs font-semibold text-slate-800 dark:text-white transition-colors cursor-pointer"
                >
                  <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span>Pediu retorno depois</span>
                </button>

                <button
                  type="button"
                  data-testid="quick-outcome-positive"
                  onClick={handleQuickPositiveInterest}
                  className="flex items-center justify-center gap-2 rounded-lg border border-emerald-300 dark:border-emerald-500/50 bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 px-3 py-2.5 text-xs font-bold text-emerald-900 dark:text-white transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Interesse / Agendar Reunião</span>
                </button>

                <button
                  type="button"
                  data-testid="quick-outcome-lost"
                  onClick={() => setIsPromptingLostReason((prev) => !prev)}
                  className="flex items-center justify-center gap-2 rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-600/15 hover:bg-red-100 dark:hover:bg-red-600/25 px-3 py-2.5 text-xs font-semibold text-red-900 dark:text-white transition-colors cursor-pointer"
                >
                  <XCircle className="h-3.5 w-3.5 text-red-600 dark:text-red-400 shrink-0" />
                  <span>Sem interesse</span>
                </button>
              </div>

              {/* Inline Prompt for "Sem interesse" */}
              {isPromptingLostReason && (
                <div
                  data-testid="lost-reason-panel"
                  className="rounded-lg border border-red-300 dark:border-red-500/50 bg-red-50/70 dark:bg-[#0D0D12] p-3 flex flex-col gap-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      Informe o motivo para mover para Perdido:
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsPromptingLostReason(false)}
                      className="text-slate-500 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {LOST_REASON_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setLostReasonInput(preset)}
                        className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                          lostReasonInput === preset
                            ? 'border-red-400 bg-red-100 dark:bg-red-500/20 text-red-900 dark:text-white'
                            : 'border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] text-slate-700 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={lostReasonInput}
                      onChange={(e) => setLostReasonInput(e.target.value)}
                      placeholder="Descreva o motivo breve..."
                      className={`${inputClass} flex-1`}
                    />
                    <button
                      type="button"
                      data-testid="confirm-lost-reason-btn"
                      onClick={handleConfirmNotInterested}
                      className="rounded-lg bg-red-600 hover:bg-red-500 px-3 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                    >
                      Confirmar Perdido
                    </button>
                  </div>
                </div>
              )}

              {/* Observation (Full-Width 3-Line Textarea) + Bottom Action Bar */}
              <div className="flex flex-col gap-2.5 pt-2 border-t border-slate-200 dark:border-[#2E2E38]">
                <label htmlFor="interaction-note-input" className={labelClass}>
                  Observação da Interação ({selectedChannel === 'Pessoal' ? 'Presencial' : selectedChannel})
                </label>
                <textarea
                  id="interaction-note-input"
                  rows={3}
                  value={interactionText}
                  onChange={(e) => setInteractionText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      handleRegisterInteraction();
                    }
                  }}
                  placeholder="Relate o que foi conversado com o cliente nesta tentativa (objeções, interesse, pontos-chave)..."
                  className="w-full min-h-[88px] resize-y rounded-lg border border-slate-300 dark:border-[#383844] bg-slate-50 dark:bg-[#0D0D11] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder-zinc-400 focus:border-[#F97316] focus:outline-none leading-relaxed"
                />
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <select
                    aria-label="Etapa após interação"
                    value={targetStatus}
                    onChange={(e) => setTargetStatus(e.target.value as LeadStatus)}
                    className="w-full sm:w-56 rounded-lg border border-slate-300 dark:border-[#383844] bg-slate-50 dark:bg-[#0D0D11] px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:border-[#F97316] focus:outline-none cursor-pointer"
                  >
                    {LEAD_STATUSES.map((st) => (
                      <option key={st} value={st} className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">
                        {st}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    data-testid="register-interaction-btn"
                    onClick={handleRegisterInteraction}
                    disabled={!interactionText.trim()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-45 px-4 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap transition-colors shadow-sm"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    <span>Registrar Interação</span>
                  </button>
                </div>
              </div>
            </section>

            {/* BLOCO 2 (Sempre Visível — Compacto): PRÓXIMO RETORNO (FOLLOW-UP) */}
            {(() => {
              const followUpPartnerOptions = Array.from(
                new Set([...teamMembers, draft.followUpOwner || '', activeUser].filter(Boolean))
              );
              const selectedFollowUpPartner =
                draft.followUpOwner?.trim() || activeUser || draft.owner || teamMembers[0] || 'Cláudio';

              const updateFollowUp = (patch: Partial<Lead>) => {
                updateDraftFields({
                  ...patch,
                  followUpOwner:
                    patch.followUpOwner !== undefined
                      ? patch.followUpOwner
                      : selectedFollowUpPartner,
                });
              };

              return (
                <section
                  data-testid="block-next-return"
                  className={`rounded-xl border bg-white dark:bg-[#15151B] shadow-xs dark:shadow-none p-3.5 flex flex-col gap-2.5 shrink-0 transition-colors ${
                    highlightFollowUpCard
                      ? 'border-sky-400 ring-2 ring-sky-500/30'
                      : 'border-slate-200 dark:border-[#2E2E38]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Calendar className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider truncate">
                        Próximo Retorno (Follow-up)
                      </h3>
                    </div>
                    {(draft.nextCallDate || draft.nextCallTime) && (
                      <span className="font-mono tabular-nums text-[11px] font-semibold text-sky-700 dark:text-sky-300 whitespace-nowrap">
                        {draft.nextCallDate ? formatDateBR(draft.nextCallDate) : 'Sem data'}
                        {draft.nextCallTime ? ` às ${draft.nextCallTime}` : ''} · {selectedFollowUpPartner}
                      </span>
                    )}
                  </div>

                  {/* Linha 1: Data Livre + Horário Livre + Atalhos de Data */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      ref={nextCallDateInputRef}
                      id="next-call-date"
                      aria-label="Data do Retorno"
                      type="date"
                      value={draft.nextCallDate || ''}
                      onChange={(e) => updateFollowUp({ nextCallDate: e.target.value })}
                      className="rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:border-[#F97316] focus:outline-none w-36"
                    />

                    <input
                      id="next-call-time"
                      aria-label="Horário do Retorno"
                      type="time"
                      value={draft.nextCallTime || ''}
                      onChange={(e) => updateFollowUp({ nextCallTime: e.target.value })}
                      className="rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:border-[#F97316] focus:outline-none w-28"
                    />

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
                          updateFollowUp({ nextCallDate: getTodayIsoDate(target) });
                        }}
                        className="px-2 py-1.5 rounded-md border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] hover:border-sky-400 text-[11px] font-medium text-slate-700 dark:text-white cursor-pointer whitespace-nowrap"
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>

                  {/* Linha 2: Horários rápidos + Atribuir retorno para (Cláudio / Elis) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-[#E4E4E7] whitespace-nowrap">
                        Atribuir retorno para:
                      </span>
                      {followUpPartnerOptions.map((member) => {
                        const active = selectedFollowUpPartner === member;
                        return (
                          <button
                            key={member}
                            type="button"
                            data-testid={`followup-owner-pill-${member}`}
                            aria-pressed={active}
                            onClick={() => updateDraftFields({ followUpOwner: member })}
                            className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#F97316] border-[#F97316] text-white'
                                : 'bg-slate-50 dark:bg-[#0D0D12] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-[#E4E4E7] hover:border-slate-400 dark:hover:border-zinc-500 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {member}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-500 dark:text-[#A1A1AA] whitespace-nowrap">Atalhos:</span>
                      {[
                        { label: '09:00', time: '09:00' },
                        { label: '14:00', time: '14:00' },
                        { label: '17:00', time: '17:00' },
                      ].map((p) => (
                        <button
                          key={p.time}
                          type="button"
                          onClick={() => updateFollowUp({ nextCallTime: p.time })}
                          className={`px-2 py-1 rounded-md border text-[11px] font-mono tabular-nums font-semibold cursor-pointer whitespace-nowrap ${
                            draft.nextCallTime === p.time
                              ? 'bg-sky-600 border-sky-500 text-white'
                              : 'border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] text-slate-700 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-zinc-500'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Linha 3: Motivo/Lembrete curto + Botão Concluir Retorno */}
                  <div className="flex items-center gap-2">
                    <input
                      id="next-call-note"
                      aria-label="Motivo ou lembrete curto"
                      type="text"
                      value={draft.nextCallNote || ''}
                      onChange={(e) => updateFollowUp({ nextCallNote: e.target.value })}
                      placeholder="Motivo / lembrete curto (ex: Decisor estava em obra, ligar cedo)"
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:border-[#F97316] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateDraftFields({
                          nextCallDate: '',
                          nextCallTime: '',
                          nextCallNote: '',
                          followUpOwner: '',
                        })
                      }
                      disabled={!draft.nextCallDate && !draft.nextCallTime && !draft.nextCallNote}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] hover:border-emerald-500 disabled:opacity-45 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-white cursor-pointer whitespace-nowrap"
                    >
                      <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                      <span>Concluir Retorno</span>
                    </button>
                  </div>
                </section>
              );
            })()}

            {/* BLOCOS 3 & 4 (Revelação Progressiva após Interesse / Agendados / Proposta / Fechado ou destravamento manual) */}
            {isMeetingProposalUnlocked && (
              <>
                {/* BLOCO 3: REUNIÃO & PRODUÇÃO DO MODELO */}
                <section
                  data-testid="meeting-prototype-card"
                  className={`rounded-xl border bg-white dark:bg-[#15151B] shadow-xs dark:shadow-none p-4 flex flex-col gap-3.5 shrink-0 transition-colors ${
                    highlightSchedule
                      ? 'border-[#F97316] ring-2 ring-orange-500/30'
                      : 'border-slate-200 dark:border-[#2E2E38]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-[#F97316] shrink-0" />
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                        Reunião & Produção do Modelo
                      </h3>
                    </div>

                    {(draft.status === 'Agendados' || draft.status === 'Proposta Enviada') && (
                      <div
                        data-testid="post-meeting-action-bar"
                        className="flex flex-wrap items-center gap-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => handlePostMeetingOutcome('won')}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-500/50 bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 px-2 py-1 text-[11px] font-semibold text-emerald-900 dark:text-white cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                          <span>Ganho</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePostMeetingOutcome('proposal_sent')}
                          className="inline-flex items-center gap-1 rounded-md border border-sky-300 dark:border-sky-500/50 bg-sky-50 dark:bg-sky-600/20 hover:bg-sky-100 dark:hover:bg-sky-600/30 px-2 py-1 text-[11px] font-semibold text-sky-900 dark:text-white cursor-pointer"
                        >
                          <span>Proposta Enviada</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePostMeetingOutcome('reschedule')}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-500/50 bg-amber-50 dark:bg-amber-600/20 hover:bg-amber-100 dark:hover:bg-amber-600/30 px-2 py-1 text-[11px] font-semibold text-amber-900 dark:text-white cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3 text-amber-600 dark:text-amber-300" />
                          <span>Reagendar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePostMeetingOutcome('lost')}
                          className="inline-flex items-center gap-1 rounded-md border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-600/20 hover:bg-red-100 dark:hover:bg-red-600/30 px-2 py-1 text-[11px] font-semibold text-red-900 dark:text-white cursor-pointer"
                        >
                          <XCircle className="h-3 w-3 text-red-600 dark:text-red-400" />
                          <span>Perdido</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Sub-bloco A: Reunião Comercial */}
                    <div className="flex flex-col gap-2.5 md:border-r md:border-slate-200 dark:md:border-[#2E2E38] md:pr-4">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                        Reunião Comercial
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
                            className={`${inputClass} font-mono tabular-nums`}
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
                            className={`${inputClass} font-mono tabular-nums`}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-6 gap-1">
                        {MEETING_TIME_SHORTCUTS.map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => updateDraftFields({ meetingTime: slot })}
                            className={`px-1 py-1 text-center rounded text-[11px] font-mono tabular-nums border cursor-pointer transition-colors ${
                              draft.meetingTime === slot
                                ? 'bg-[#F97316] text-white border-[#F97316]'
                                : 'bg-slate-50 dark:bg-[#0D0D12] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-zinc-500'
                            }`}
                          >
                            {slot}
                          </button>
                        ))}
                      </div>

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
                                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-orange-50 dark:bg-orange-500/20 border-[#F97316] text-orange-800 dark:text-white'
                                    : 'bg-slate-50 dark:bg-[#0D0D12] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white'
                                }`}
                              >
                                {fmt}
                              </button>
                            );
                          })}
                        </div>
                      </div>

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
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] hover:border-slate-400 dark:hover:border-zinc-500 disabled:opacity-40 px-2.5 py-2 text-[11px] font-semibold text-slate-800 dark:text-white cursor-pointer shrink-0"
                          >
                            {copiedField === 'meeting' ? (
                              <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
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
                              className="inline-flex items-center gap-1 rounded-lg bg-[#F97316] hover:bg-[#EA580C] px-2.5 py-2 text-[11px] font-bold text-white whitespace-nowrap shrink-0"
                            >
                              <Video className="h-3 w-3" />
                              <span>Entrar</span>
                            </a>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 pt-1">
                        {reminderWhatsappUrl ? (
                          <a
                            href={reminderWhatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            data-testid="whatsapp-reminder-btn"
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-bold text-white transition-colors"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Enviar Lembrete WhatsApp</span>
                          </a>
                        ) : (
                          <button
                            type="button"
                            disabled
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] px-3 py-2 text-xs font-medium text-slate-500 dark:text-[#E4E4E7] opacity-60 cursor-not-allowed"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Enviar Lembrete WhatsApp (sem telefone)</span>
                          </button>
                        )}

                        {draft.nextFollowUp && (
                          <button
                            type="button"
                            onClick={() => setIsCancellingMeeting(true)}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-600/15 hover:bg-red-100 dark:hover:bg-red-600/25 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-200 transition-colors cursor-pointer"
                          >
                            <XCircle className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                            <span>Cancelar Reunião</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Sub-bloco B: Esteira do Modelo / Protótipo */}
                    <div className="flex flex-col gap-2.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        Esteira do Modelo / Protótipo
                      </span>

                      <div>
                        <span className={labelClass}>Status do Protótipo</span>
                        <div className="grid grid-cols-1 gap-1.5">
                          {(
                            [
                              {
                                value: 'pending',
                                label: '🔴 Pendente (Criar Modelo)',
                                activeClass:
                                  'border-red-400 dark:border-red-500 bg-red-50 dark:bg-red-500/20 text-red-900 dark:text-white',
                              },
                              {
                                value: 'in_progress',
                                label: '🟡 Em Produção',
                                activeClass:
                                  'border-amber-400 dark:border-amber-500 bg-amber-50 dark:bg-amber-500/20 text-amber-900 dark:text-white',
                              },
                              {
                                value: 'ready',
                                label: '🟢 Modelo Pronto para Apresentar',
                                activeClass:
                                  'border-emerald-400 dark:border-emerald-500 bg-emerald-50 dark:bg-emerald-500/20 text-emerald-900 dark:text-white',
                              },
                            ] as const
                          ).map((opt) => {
                            const isSelected = (draft.prototypeStatus || 'pending') === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => updateDraftFields({ prototypeStatus: opt.value })}
                                className={`text-left px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                                  isSelected
                                    ? opt.activeClass
                                    : 'border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] text-slate-700 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-zinc-500'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label htmlFor="ed-prototype-url" className={labelClass}>
                          Link do Modelo / Protótipo (Preview Vercel)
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
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] hover:border-slate-400 dark:hover:border-zinc-500 disabled:opacity-40 px-2.5 py-2 text-[11px] font-semibold text-slate-800 dark:text-white cursor-pointer shrink-0"
                          >
                            {copiedField === 'prototype' ? (
                              <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            <span>{copiedField === 'prototype' ? 'Copiado' : 'Copiar'}</span>
                          </button>
                          {prototypePreviewUrl && (
                            <a
                              href={prototypePreviewUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-500/50 bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 px-2.5 py-2 text-[11px] font-bold text-emerald-900 dark:text-white whitespace-nowrap shrink-0"
                            >
                              <Layers className="h-3 w-3 text-emerald-600 dark:text-emerald-300" />
                              <span>Abrir Preview</span>
                            </a>
                          )}
                        </div>
                      </div>

                      <div>
                        <span className={labelClass}>Checklist Pré-Call</span>
                        <div className="flex flex-col gap-1.5 rounded-lg border border-slate-200 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] p-2.5">
                          {(
                            [
                              { key: 'auditedSiteGbp', label: 'Site/GBP auditado' },
                              { key: 'adaptedToNiche', label: 'Modelo adaptado ao nicho' },
                              { key: 'testedMobile', label: 'Link testado no mobile' },
                            ] as const
                          ).map((item) => (
                            <label
                              key={item.key}
                              className="flex items-center gap-2 text-xs text-slate-800 dark:text-white cursor-pointer select-none"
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
                                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#070709] accent-emerald-500 cursor-pointer"
                              />
                              <span
                                className={
                                  checklist[item.key]
                                    ? 'text-emerald-700 dark:text-emerald-300 font-semibold'
                                    : 'text-slate-800 dark:text-white'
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
                </section>

                {/* BLOCO 4: PROPOSTA COMERCIAL & CONTRATO (AUTENTIQUE) */}
                <LeadProposalContractCard
                  draft={draft}
                  activeUser={activeUser}
                  logoUrl={logoUrl}
                  companyName={companyName}
                  onUpdateDraft={updateDraftFields}
                  onSaveImmediate={commitImmediateUpdate}
                  onGenerateQuote={onGenerateQuote}
                />
              </>
            )}

            {/* Manual Unlock Link at bottom of Left Column when Blocks 3 & 4 are still locked */}
            {!isMeetingProposalUnlocked && (
              <div className="pt-1 pb-2 flex justify-center">
                <button
                  type="button"
                  data-testid="manual-unlock-meeting-proposal"
                  onClick={() => setManuallyUnlocked(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-[#E4E4E7] hover:text-orange-600 dark:hover:text-orange-300 underline underline-offset-4 cursor-pointer py-1.5 transition-colors"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  <span>+ Destravar Reunião e Proposta manualmente</span>
                </button>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN (50%): PRESENÇA DIGITAL & DADOS CADASTRAIS */}
          <div
            data-testid="lead-modal-right-col"
            className="lg:h-full lg:overflow-y-auto modal-scroll p-5 sm:p-6 space-y-5"
          >
            {/* BLOCO 1 (Fixo no Topo da Coluna Direita): PRESENÇA DIGITAL & LINKS RÁPIDOS */}
            <section
              data-testid="digital-presence-block"
              className={cardClass}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Globe className="h-4 w-4 text-[#F97316] shrink-0" />
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider truncate">
                    Presença Digital & Links Rápidos
                  </h3>
                </div>
                <button
                  type="button"
                  data-testid="add-custom-link-btn"
                  onClick={handleStartAddCustomLink}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] hover:border-[#F97316] px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-white cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Plus className="h-3.5 w-3.5 text-[#F97316]" />
                  <span>Novo Link</span>
                </button>
              </div>

              {/* Compact Visual Link Pills (Built-in + Custom Links) */}
              <div className="flex flex-wrap items-center gap-2">
                {builtinLinks
                  .filter((item) => item.alwaysShow)
                  .map((item) => {
                    const rawVal = draft[item.key] || '';
                    const href = normalizeExternalUrl(rawVal);
                    const isFilled = Boolean(href);

                    if (isFilled && href) {
                      return (
                        <div
                          key={item.key}
                          className="inline-flex items-center rounded-lg border border-slate-300 dark:border-zinc-500 bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-white overflow-hidden"
                        >
                          <a
                            href={href}
                            target="_blank"
                            rel="noopener noreferrer"
                            data-testid={`quick-link-open-${item.key}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-zinc-700 transition-colors whitespace-nowrap"
                          >
                            {item.icon}
                            <span>{item.label}</span>
                            <ExternalLink className="h-3 w-3 text-orange-600 dark:text-orange-300 shrink-0" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleOpenBuiltinEditor(item.key)}
                            aria-label={`Editar ${item.label}`}
                            data-testid={`quick-link-edit-${item.key}`}
                            className="px-2 py-1.5 border-l border-slate-300 dark:border-zinc-600 text-slate-600 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer transition-colors"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleOpenBuiltinEditor(item.key)}
                        data-testid={`quick-link-add-${item.key}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] opacity-75 dark:opacity-55 hover:opacity-100 hover:border-slate-400 dark:hover:border-zinc-400 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white cursor-pointer transition-all whitespace-nowrap"
                      >
                        {item.icon}
                        <span>{item.label}</span>
                        <Plus className="h-3 w-3 opacity-80" />
                      </button>
                    );
                  })}

                {customLinks.map((custom) => {
                  const href = normalizeExternalUrl(custom.url);
                  return (
                    <div
                      key={custom.id}
                      data-testid={`custom-link-pill-${custom.id}`}
                      className="inline-flex items-center rounded-lg border border-slate-300 dark:border-zinc-500 bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-white overflow-hidden"
                    >
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-zinc-700 transition-colors whitespace-nowrap"
                        >
                          <Link2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>{custom.label}</span>
                          <ExternalLink className="h-3 w-3 text-orange-600 dark:text-orange-300 shrink-0" />
                        </a>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                          <Link2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          <span>{custom.label}</span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOpenEditCustomLink(custom)}
                        aria-label={`Editar ${custom.label}`}
                        className="px-2 py-1.5 border-l border-slate-300 dark:border-zinc-600 text-slate-600 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomLink(custom.id)}
                        aria-label={`Remover ${custom.label}`}
                        className="px-2 py-1.5 border-l border-slate-300 dark:border-zinc-600 text-slate-600 dark:text-[#E4E4E7] hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Inline Editor for Built-in Channel URL */}
              {editingBuiltinLink && (
                <div
                  data-testid="inline-builtin-link-editor"
                  className="rounded-lg border border-[#F97316]/60 bg-slate-50 dark:bg-[#0D0D12] p-2.5 flex flex-wrap items-center gap-2"
                >
                  <span className="text-xs font-bold text-slate-900 dark:text-white whitespace-nowrap">
                    {builtinLinks.find((b) => b.key === editingBuiltinLink)?.label}:
                  </span>
                  <input
                    type="text"
                    autoFocus
                    value={builtinLinkInput}
                    onChange={(e) => setBuiltinLinkInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveBuiltinLink();
                      }
                    }}
                    placeholder={
                      builtinLinks.find((b) => b.key === editingBuiltinLink)?.placeholder ||
                      'https://...'
                    }
                    className={`${inputClass} flex-1 min-w-[180px]`}
                  />
                  <button
                    type="button"
                    onClick={handleSaveBuiltinLink}
                    data-testid="save-builtin-link-btn"
                    className="rounded-lg bg-[#F97316] hover:bg-[#EA580C] px-3 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Salvar URL
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingBuiltinLink(null)}
                    className="rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              )}

              {/* Inline Editor for Existing Custom Link */}
              {editingCustomLinkId && (
                <div
                  data-testid="inline-custom-link-editor"
                  className="rounded-lg border border-[#F97316]/60 bg-slate-50 dark:bg-[#0D0D12] p-2.5 flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    value={editingCustomLabel}
                    onChange={(e) => setEditingCustomLabel(e.target.value)}
                    placeholder="Nome (ex: TikTok)"
                    className={`${inputClass} w-36`}
                  />
                  <input
                    type="text"
                    value={editingCustomUrl}
                    onChange={(e) => setEditingCustomUrl(e.target.value)}
                    placeholder="https://..."
                    className={`${inputClass} flex-1 min-w-[180px]`}
                  />
                  <button
                    type="button"
                    onClick={handleSaveEditedCustomLink}
                    className="rounded-lg bg-[#F97316] hover:bg-[#EA580C] px-3 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Atualizar
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingCustomLinkId(null)}
                    className="rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              )}

              {/* Inline Creator for "+ Novo Link" */}
              {isAddingCustomLink && (
                <div
                  data-testid="new-custom-link-form"
                  className="rounded-lg border border-[#F97316]/60 bg-slate-50 dark:bg-[#0D0D12] p-2.5 flex flex-wrap items-center gap-2"
                >
                  <input
                    type="text"
                    autoFocus
                    value={newCustomLabel}
                    onChange={(e) => setNewCustomLabel(e.target.value)}
                    placeholder="Nome (ex: TikTok, YouTube, Linktree)"
                    data-testid="new-custom-link-label"
                    className={`${inputClass} w-48`}
                  />
                  <input
                    type="text"
                    value={newCustomUrl}
                    onChange={(e) => setNewCustomUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveNewCustomLink();
                      }
                    }}
                    placeholder="https://..."
                    data-testid="new-custom-link-url"
                    className={`${inputClass} flex-1 min-w-[180px]`}
                  />
                  <button
                    type="button"
                    onClick={handleSaveNewCustomLink}
                    disabled={!newCustomUrl.trim()}
                    data-testid="save-custom-link-btn"
                    className="rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-45 px-3 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    Adicionar
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsAddingCustomLink(false)}
                    className="rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </section>

            {/* BLOCO 2 (Meio — Destaque Principal da Coluna Direita): HISTÓRICO UNIFICADO DE ATENDIMENTOS */}
            <section
              data-testid="block-unified-history"
              className="rounded-xl border border-slate-200 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] shadow-xs dark:shadow-none p-4 flex flex-col gap-3 shrink-0 min-h-[260px] transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Clock className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider truncate">
                    Histórico Unificado de Atendimentos
                  </h3>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                  {(() => {
                    const isSavingNow = isSavingToSheets || sheetsSaveStatus === 'saving';
                    const isSavedNow = !isSavingNow && isConnected && sheetsSaveStatus === 'saved';
                    const isErrorNow = !isSavingNow && isConnected && sheetsSaveStatus === 'error';
                    if (!isSavingNow && !isSavedNow && !isErrorNow) return null;
                    return (
                      <span
                        data-testid="sheets-sync-feedback"
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                          isSavingNow
                            ? 'border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-500/45 dark:bg-orange-950/30 dark:text-orange-300'
                            : isSavedNow
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/45 dark:bg-emerald-950/30 dark:text-emerald-300'
                              : 'border-red-300 bg-red-50 text-red-800 dark:border-red-500/45 dark:bg-red-950/30 dark:text-red-300'
                        }`}
                      >
                        {isSavingNow
                          ? 'Sincronizando com planilha...'
                          : isSavedNow
                            ? '✓ Salvo e compartilhado'
                            : 'Erro ao sincronizar'}
                      </span>
                    );
                  })()}
                  <span
                    data-testid="unified-history-count"
                    className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-bold whitespace-nowrap"
                  >
                    {serviceLogs.length} {serviceLogs.length === 1 ? 'registro' : 'registros'}
                  </span>
                  {isConnected && onRefreshFromSheets && (
                    <button
                      type="button"
                      data-testid="refresh-lead-sheets-btn"
                      onClick={onRefreshFromSheets}
                      disabled={isSyncing || isSavingToSheets}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] hover:border-slate-400 dark:hover:border-zinc-500 disabled:opacity-50 px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-white cursor-pointer transition-colors"
                    >
                      <RefreshCw className={`h-3 w-3 ${isSyncing ? 'animate-spin text-orange-500 dark:text-orange-400' : ''}`} />
                      <span>Atualizar</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Card Fixo de Destaque no Topo do Histórico: DIAGNÓSTICO & BRIEFING INICIAL */}
              <div
                data-testid="unified-diagnostic-briefing-card"
                className="rounded-lg border border-orange-300 dark:border-orange-500/40 bg-orange-50/40 dark:bg-[#0D0D12] p-3.5 flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Sparkles className="h-3.5 w-3.5 text-[#F97316] shrink-0" />
                    <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider truncate">
                      Diagnóstico & Briefing Inicial
                    </span>
                  </div>
                  {!isEditingBriefing ? (
                    <button
                      type="button"
                      data-testid="edit-briefing-btn"
                      onClick={() => setIsEditingBriefing(true)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] hover:border-[#F97316] px-2.5 py-1 text-[11px] font-semibold text-slate-800 dark:text-white cursor-pointer"
                    >
                      <Edit3 className="h-3 w-3" />
                      <span>Editar</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          isNotesDirtyRef.current = false;
                          isBriefingDirtyRef.current = false;
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  websiteOrSocial: lead.websiteOrSocial,
                                  notes: lead.notes,
                                }
                              : prev
                          );
                          setIsEditingBriefing(false);
                        }}
                        className="rounded-md border border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        data-testid="save-briefing-btn"
                        onClick={handleSaveBriefing}
                        className="inline-flex items-center gap-1 rounded-md bg-[#F97316] hover:bg-[#EA580C] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                      >
                        <Save className="h-3 w-3" />
                        <span>Salvar Briefing</span>
                      </button>
                    </div>
                  )}
                </div>

                {!isEditingBriefing ? (
                  <div className="space-y-1.5 text-xs">
                    {diagnosticDisplay && (
                      <p className="text-slate-700 dark:text-white leading-relaxed">
                        <strong className="text-orange-700 dark:text-orange-300">Diagnóstico:</strong>{' '}
                        {diagnosticDisplay}
                      </p>
                    )}
                    {draft.notes?.trim() ? (
                      <p className="text-slate-700 dark:text-white whitespace-pre-wrap leading-relaxed">
                        <strong className="text-slate-900 dark:text-white">Briefing / Anotações:</strong>{' '}
                        {draft.notes.trim()}
                      </p>
                    ) : (
                      !diagnosticDisplay && (
                        <p className="text-slate-500 dark:text-zinc-300">
                          Nenhum diagnóstico ou briefing inicial registrado. Clique em Editar para adicionar.
                        </p>
                      )
                    )}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {DIAGNOSTIC_TAGS.map((tag) => {
                        const isSelected = parsedDiagnostic.selectedTags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => {
                              isBriefingDirtyRef.current = true;
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      websiteOrSocial: toggleDiagnosticTag(
                                        prev.websiteOrSocial,
                                        tag
                                      ),
                                    }
                                  : prev
                              );
                            }}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-orange-100 dark:bg-orange-500/20 border-[#F97316] text-orange-900 dark:text-white'
                                : 'bg-white dark:bg-[#15151B] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {isSelected ? `✓ ${tag}` : tag}
                          </button>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      data-testid="briefing-diagnostic-input"
                      value={parsedDiagnostic.customText}
                      onChange={(e) => {
                        isBriefingDirtyRef.current = true;
                        const nextText = e.target.value;
                        setDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                websiteOrSocial: composeDiagnosticValue(
                                  parseDiagnosticValue(prev.websiteOrSocial).selectedTags,
                                  nextText
                                ),
                              }
                            : prev
                        );
                      }}
                      placeholder="Observação complementar de diagnóstico..."
                      className={inputClass}
                    />

                    <textarea
                      rows={3}
                      data-testid="briefing-notes-textarea"
                      value={draft.notes}
                      onChange={(e) => {
                        isNotesDirtyRef.current = true;
                        isBriefingDirtyRef.current = true;
                        setDraft({ ...draft, notes: e.target.value });
                      }}
                      placeholder="Briefing inicial e anotações compartilhadas entre os sócios..."
                      className={`${inputClass} resize-y leading-relaxed`}
                    />
                  </div>
                )}
              </div>

              {/* Chronological Service Logs */}
              <div className="flex flex-col gap-2">
                {serviceLogs.length === 0 ? (
                  isCorruptedRemoteLogs ? (
                    <div className="py-5 px-3.5 text-center text-xs text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-500/10 rounded-lg space-y-1.5">
                      <p className="font-bold text-amber-800 dark:text-amber-300">
                        Registros antigos incompatíveis na planilha
                      </p>
                      <p className="text-[11px] text-amber-800 dark:text-zinc-300 leading-relaxed">
                        Este lead possui registros antigos no formato <code className="font-mono text-amber-900 dark:text-amber-300">[object Object]</code>. Use <strong>Enviar tudo agora</strong> nas Configurações a partir de um aparelho que ainda exiba o histórico.
                      </p>
                    </div>
                  ) : (
                    <div className="py-8 px-3 text-center text-xs text-slate-500 dark:text-zinc-300 border border-dashed border-slate-300 dark:border-[#2E2E38] rounded-lg">
                      Nenhum registro de atendimento realizado ainda. Use os botões de resultado rápido ou o campo de relato à esquerda para registrar o primeiro contato.
                    </div>
                  )
                ) : (
                  serviceLogs.map((log) => {
                    const authorName = log.author?.trim() || 'Sócio';
                    const isClaudio = authorName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === 'claudio';
                    const isElis = authorName.toLowerCase() === 'elis';
                    const authorBadgeClass = isClaudio
                      ? 'border-orange-300 bg-orange-50 text-orange-800 dark:border-orange-500/45 dark:bg-orange-500/15 dark:text-orange-200'
                      : isElis
                        ? 'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-500/45 dark:bg-sky-500/15 dark:text-sky-200'
                        : 'border-slate-300 bg-white text-slate-800 dark:border-zinc-700 dark:bg-[#15151B] dark:text-zinc-200';
                    return (
                      <div
                        key={log.id}
                        data-testid={`history-log-item-${log.id}`}
                        className="rounded-lg border border-slate-200 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] p-3 flex flex-col gap-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-300 border-b border-slate-200 dark:border-[#2E2E38] pb-1.5">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-bold whitespace-nowrap">
                              {log.timestamp}
                            </span>
                            {log.contactType && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`font-bold whitespace-nowrap ${
                                    log.contactType === 'Ligação'
                                      ? 'text-orange-600 dark:text-orange-400'
                                      : log.contactType === 'WhatsApp'
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-amber-700 dark:text-amber-300'
                                  }`}
                                >
                                  {log.contactType === 'Pessoal' ? 'Presencial' : log.contactType}
                                </span>
                              </>
                            )}
                            <span
                              data-testid="history-log-author-badge"
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${authorBadgeClass}`}
                            >
                              <span aria-hidden="true">👤</span>
                              <span>{authorName}</span>
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteServiceLog(log.id)}
                            aria-label={`Remover registro de ${log.timestamp}`}
                            title="Remover registro"
                            className="text-slate-400 dark:text-zinc-300 hover:text-red-600 dark:hover:text-red-400 cursor-pointer p-0.5 shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {log.scheduledBadge && (
                          <div className="inline-flex items-center gap-1.5 self-start rounded-md border border-orange-300 dark:border-orange-500/50 bg-orange-50 dark:bg-orange-500/15 px-2 py-0.5 text-[11px] font-semibold text-orange-800 dark:text-orange-200">
                            {log.scheduledBadge}
                          </div>
                        )}
                        <p className="text-slate-800 dark:text-white whitespace-pre-wrap leading-relaxed">
                          {log.content}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-300">
                          {log.targetStatus && (
                            <span>
                              Etapa:{' '}
                              <span className="text-orange-700 dark:text-orange-300 font-semibold">
                                {log.targetStatus}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            {/* BLOCO 3 (Base da Coluna Direita): INFORMAÇÕES CADASTRAIS */}
            <section
              data-testid="registration-data-block"
              className={cardClass}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                  Informações Cadastrais
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-[#E4E4E7]">
                  Dados principais & faturamento
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="ed-company" className={labelClass}>
                    Nome da Empresa <span className="text-red-500 dark:text-red-400">*</span>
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
                      const nextSt = e.target.value as LeadStatus;
                      isStatusDirtyRef.current = true;
                      setTargetStatus(nextSt);
                      updateDraftFields({ status: nextSt });
                    }}
                    className={`${inputClass} cursor-pointer`}
                  >
                    {LEAD_STATUSES.map((st) => (
                      <option key={st} value={st} className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">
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
                    className={`${inputClass} cursor-pointer`}
                  >
                    {Array.from(new Set([...teamMembers, draft.owner])).map((member) => (
                      <option key={member} value={member} className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">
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
                    placeholder="Nome do responsável"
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
                    placeholder="(54) 99999-0000"
                    className={`${inputClass} font-mono tabular-nums`}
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
                    placeholder="Ex: Clínica, Advocacia..."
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
                    step="50"
                    value={draft.estimatedValue}
                    onChange={(e) =>
                      updateDraftFields({
                        estimatedValue: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>

                <div>
                  <label htmlFor="ed-client-email" className={labelClass}>
                    E-mail Corporativo (Autentique)
                  </label>
                  <input
                    id="ed-client-email"
                    type="email"
                    value={draft.clientEmail || ''}
                    onChange={(e) => updateDraftFields({ clientEmail: e.target.value })}
                    placeholder="contato@empresa.com.br"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="ed-client-taxid" className={labelClass}>
                    CPF / CNPJ
                  </label>
                  <input
                    id="ed-client-taxid"
                    type="text"
                    inputMode="numeric"
                    value={draft.clientTaxId || ''}
                    onChange={(e) =>
                      updateDraftFields({ clientTaxId: formatCpfCnpjMask(e.target.value) })
                    }
                    placeholder="000.000.000-00 ou 00.000.000/0000-00"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>

                {/* Endereço Resumido: linha única com indicador de preenchido/pendente */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="ed-client-address" className="text-xs font-semibold text-slate-800 dark:text-white truncate">
                      Endereço Resumido
                    </label>
                    <span
                      data-testid="address-status-indicator"
                      className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                        addressFilled ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {addressFilled ? '✓ Preenchido' : 'Pendente'}
                    </span>
                  </div>
                  <input
                    id="ed-client-address"
                    type="text"
                    value={draft.clientAddress || ''}
                    onChange={(e) => updateDraftFields({ clientAddress: e.target.value })}
                    placeholder="Ex: Caxias do Sul / RS ou Rua Júlio de Castilhos, 1250"
                    className={inputClass}
                  />
                </div>
              </div>
            </section>
          </div>
        </div>

        {/* Fixed Bottom Bar (56px) */}
        <footer className="min-h-[56px] shrink-0 px-3 sm:px-6 py-2.5 border-t border-slate-200 dark:border-[#2E2E38] bg-white dark:bg-[#0D0D12] flex items-center justify-between gap-2 sm:gap-3">
          {!confirmingDelete ? (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 sm:px-3 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Excluir</span>
              <span className="hidden sm:inline">Excluir Lead</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onDelete(draft.id);
                  onClose();
                }}
                className="rounded-lg bg-red-600 hover:bg-red-500 px-3 py-2 text-xs font-bold text-white cursor-pointer whitespace-nowrap"
              >
                Confirmar exclusão
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete(false)}
                className="text-xs font-medium text-slate-600 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white cursor-pointer px-2 whitespace-nowrap"
              >
                Cancelar
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 sm:px-4 py-2 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#15151B] text-xs font-semibold text-slate-800 dark:text-white hover:border-slate-400 dark:hover:border-zinc-500 cursor-pointer transition-colors whitespace-nowrap"
            >
              <span className="sm:hidden">Fechar</span>
              <span className="hidden sm:inline">Cancelar / Fechar</span>
            </button>
            <button
              type="submit"
              data-testid="save-lead-changes-btn"
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-5 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-xs font-bold text-white cursor-pointer shadow-md transition-colors whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Salvar</span>
              <span className="hidden sm:inline">Salvar Alterações</span>
            </button>
          </div>
        </footer>
      </form>

      {isCancellingMeeting && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 dark:bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <XCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
                <span>Cancelar Reunião — {draft.companyName}</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsCancellingMeeting(false)}
                className="text-slate-500 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3">
              <div>
                <label className={labelClass}>Motivo do Cancelamento</label>
                <select
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className={`${inputClass} cursor-pointer`}
                >
                  <option value="Cliente desmarcou" className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">Cliente desmarcou</option>
                  <option value="Sem interesse" className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">Sem interesse</option>
                  <option value="Erro de agendamento" className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">Erro de agendamento</option>
                  <option value="Outro motivo" className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">Outro motivo</option>
                </select>
              </div>

              <div>
                <label className={labelClass}>Mover Lead para a Etapa</label>
                <select
                  value={cancelTargetStatus}
                  onChange={(e) => setCancelTargetStatus(e.target.value as LeadStatus)}
                  className={`${inputClass} cursor-pointer`}
                >
                  <option value="Interesse / Conversa" className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">Interesse / Conversa</option>
                  <option value="Perdido" className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">Perdido</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#2E2E38]">
              <button
                type="button"
                onClick={() => setIsCancellingMeeting(false)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] text-xs font-semibold text-slate-800 dark:text-white hover:border-slate-400 dark:hover:border-zinc-500 cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelMeeting}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-bold text-white shadow-md cursor-pointer"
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
