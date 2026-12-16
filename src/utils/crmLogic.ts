import {
  CustomLeadLink,
  FollowUpUrgency,
  LEAD_STATUSES,
  Lead,
  LeadStatus,
  MeetingFormat,
  PrototypeChecklist,
  PrototypeStatus,
  ServiceLog,
} from '../types/crm';
import {
  normalizeContractStatus,
  normalizeProposalScopes,
} from './proposalLogic';

export const NICHE_SUGGESTIONS = [
  'Clínica',
  'Restaurante',
  'Advocacia',
  'Imobiliária',
  'Estética',
  'Outro',
] as const;

export const DIAGNOSTIC_TAGS = [
  'Sem Site',
  'Site Antigo/Ruim',
  'Sem GBP',
  'GBP Desatualizado',
  'Não aparece no Google',
  'Anúncios Ruins',
] as const;

export const NEW_PROSPECT_DIAGNOSTIC_TAGS = [
  'Sem Site',
  'Site Antigo / Wix',
  'Sem GBP',
  'GBP Incompleto',
  'Poucas Avaliações',
  'Sem WhatsApp',
] as const;

export const BASE_NEW_PROSPECT_NICHES = [
  'Serviços / Manutenção',
  'Clínica / Saúde',
  'Construção / Reformas',
  'Advocacia',
  'Estética',
  'Restaurante',
  'Comércio',
] as const;

export const CUSTOM_NICHES_STORAGE_KEY = 'bora_crm_custom_niches_v1';

export const NEW_PROSPECT_VALUE_SHORTCUTS = [1799, 1999, 2499] as const;

export const MEETING_TIME_SHORTCUTS = [
  '09:00',
  '10:00',
  '14:00',
  '15:00',
  '16:00',
  '17:00',
] as const;

export const MEETING_FORMATS: readonly MeetingFormat[] = [
  'Online / Meet',
  'Presencial',
  'WhatsApp Vídeo',
];

export const DEFAULT_PROTOTYPE_CHECKLIST: PrototypeChecklist = {
  auditedSiteGbp: false,
  adaptedToNiche: false,
  testedMobile: false,
};

export function formatCurrencyBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(safe);
}

export function getTodayIsoDate(referenceDate: Date = new Date()): string {
  const year = referenceDate.getFullYear();
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const day = String(referenceDate.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDateBR(dateStr: string): string {
  if (!dateStr) return '—';
  const isoDateMatch = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoDateMatch) {
    return `${isoDateMatch[3]}/${isoDateMatch[2]}/${isoDateMatch[1]}`;
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('pt-BR').format(parsed);
}

export function getFollowUpUrgency(
  nextFollowUp: string,
  status: LeadStatus,
  referenceDate: Date = new Date()
): FollowUpUrgency {
  if (!nextFollowUp || status === 'Fechado (Ganho)' || status === 'Perdido') {
    return 'none';
  }
  const match = nextFollowUp.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return 'none';

  const todayStr = getTodayIsoDate(referenceDate);
  const targetStr = `${match[1]}-${match[2]}-${match[3]}`;

  if (targetStr < todayStr) return 'overdue';
  if (targetStr === todayStr) return 'today';

  const todayDate = new Date(`${todayStr}T00:00:00`);
  const targetDate = new Date(`${targetStr}T00:00:00`);
  const diffDays = Math.round((targetDate.getTime() - todayDate.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays <= 3) return 'upcoming';
  return 'future';
}

export interface FollowUpAlertsResult {
  overdue: Lead[];
  today: Lead[];
  totalCount: number;
}

export function getFollowUpAlerts(
  leads: Lead[],
  referenceDate: Date = new Date()
): FollowUpAlertsResult {
  const overdue: Lead[] = [];
  const today: Lead[] = [];

  for (const lead of leads) {
    const urgency = getFollowUpUrgency(lead.nextFollowUp, lead.status, referenceDate);
    if (urgency === 'overdue') {
      overdue.push(lead);
    } else if (urgency === 'today') {
      today.push(lead);
    }
  }

  overdue.sort((a, b) => a.nextFollowUp.localeCompare(b.nextFollowUp) || a.companyName.localeCompare(b.companyName));
  today.sort((a, b) => a.companyName.localeCompare(b.companyName));

  return {
    overdue,
    today,
    totalCount: overdue.length + today.length,
  };
}

export function buildWhatsAppUrl(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8) return null;
  const normalized = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
  return `https://wa.me/${normalized}`;
}

export function buildMeetingReminderWhatsAppUrl(lead: Lead): string | null {
  const baseUrl = buildWhatsAppUrl(lead.phone);
  if (!baseUrl) return null;

  const contact = lead.contactName?.trim() || lead.companyName?.trim() || 'tudo bem';
  const dateLabel = lead.nextFollowUp ? formatDateBR(lead.nextFollowUp) : 'a confirmar';
  const timeLabel = lead.meetingTime?.trim() ? ` às ${lead.meetingTime.trim()}` : '';
  const formatLabel = lead.meetingFormat || 'Online / Meet';
  const linkNormalized = normalizeExternalUrl(lead.meetingUrl || '');
  const linkLine = linkNormalized ? `\nLink da reunião: ${linkNormalized}` : '';

  const message = `Olá, ${contact}! Passando para confirmar nossa reunião (${formatLabel}) da ${lead.companyName} para o dia ${dateLabel}${timeLabel}, onde vamos apresentar o rascunho do novo site.${linkLine}\nAté lá!`;
  return `${baseUrl}?text=${encodeURIComponent(message)}`;
}

export function parseDiagnosticValue(
  raw: string,
  tagsList: readonly string[] = DIAGNOSTIC_TAGS
): {
  selectedTags: string[];
  customText: string;
} {
  const tokens = (raw || '')
    .split(/[,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const selectedTags: string[] = [];
  const customParts: string[] = [];
  const tagByLower = new Map(tagsList.map((tag) => [tag.toLowerCase(), tag]));

  for (const token of tokens) {
    const matched = tagByLower.get(token.toLowerCase());
    if (matched) {
      if (!selectedTags.includes(matched)) {
        selectedTags.push(matched);
      }
    } else {
      customParts.push(token);
    }
  }

  return {
    selectedTags,
    customText: customParts.join(', '),
  };
}

export function composeDiagnosticValue(
  selectedTags: string[],
  customText: string,
  tagsList: readonly string[] = DIAGNOSTIC_TAGS
): string {
  const cleanTags = tagsList.filter((tag) => selectedTags.includes(tag));
  const trimmedCustom = customText.trim();
  const parts = trimmedCustom ? [...cleanTags, trimmedCustom] : cleanTags;
  return parts.join(', ');
}

export function toggleDiagnosticTag(
  raw: string,
  tag: string,
  tagsList: readonly string[] = DIAGNOSTIC_TAGS
): string {
  const { selectedTags, customText } = parseDiagnosticValue(raw, tagsList);
  const exists = selectedTags.includes(tag);
  const nextTags = exists ? selectedTags.filter((t) => t !== tag) : [...selectedTags, tag];
  return composeDiagnosticValue(nextTags, customText, tagsList);
}

export function formatPhoneMaskBR(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '').slice(0, 11);
  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export type DigitalUrlFieldTarget =
  | 'websiteUrl'
  | 'googleBusinessUrl'
  | 'instagramUrl'
  | 'facebookUrl';

export function detectDigitalPresenceTarget(rawUrl: string): DigitalUrlFieldTarget | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !trimmed.includes('.')) return null;

  if (/(^|\/\/|www\.)(instagram\.com|instagr\.am)(\/|$|\?)/i.test(trimmed)) {
    return 'instagramUrl';
  }
  if (
    /(maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.|google\.[^/]+\/maps|share\.google|g\.page|business\.google\.com)/i.test(
      trimmed
    )
  ) {
    return 'googleBusinessUrl';
  }
  if (/(^|\/\/|www\.|m\.)(facebook\.com|fb\.com|fb\.me|fb\.watch)(\/|$|\?)/i.test(trimmed)) {
    return 'facebookUrl';
  }
  return null;
}

export function buildNicheCatalog(
  leadNiches: readonly string[],
  customNiches: readonly string[] = []
): string[] {
  const seen = new Set<string>();
  const catalog: string[] = [];

  const pushUnique = (raw: string) => {
    const clean = (raw || '').trim();
    if (!clean) return;
    const key = clean.toLocaleLowerCase('pt-BR');
    if (seen.has(key)) return;
    seen.add(key);
    catalog.push(clean);
  };

  for (const base of BASE_NEW_PROSPECT_NICHES) pushUnique(base);
  for (const existing of leadNiches) pushUnique(existing);
  for (const custom of customNiches) pushUnique(custom);

  return catalog;
}

export function loadCustomNichesFromStorage(): string[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CUSTOM_NICHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function saveCustomNicheToStorage(niche: string): string[] {
  const clean = niche.trim();
  const current = loadCustomNichesFromStorage();
  if (!clean) return current;
  const exists = current.some(
    (item) => item.toLocaleLowerCase('pt-BR') === clean.toLocaleLowerCase('pt-BR')
  );
  const next = exists ? current : [...current, clean];
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CUSTOM_NICHES_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore storage errors
  }
  return next;
}

export type AgendaBucket = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later';

export interface ScheduledMeetingItem {
  lead: Lead;
  bucket: AgendaBucket;
  dateStr: string;
  timeStr: string;
}

export interface MeetingRadarSummary {
  scheduledMeetings: ScheduledMeetingItem[];
  nextMeeting: ScheduledMeetingItem | null;
  pendingPrototypeLeads: Lead[];
  pendingPrototypeCount: number;
  agendaGroups: { bucket: AgendaBucket; label: string; items: ScheduledMeetingItem[] }[];
}

export function isScheduledMeetingLead(lead: Lead): boolean {
  if (lead.status === 'Fechado (Ganho)' || lead.status === 'Perdido') {
    return false;
  }
  const hasDate = Boolean(lead.nextFollowUp && /^\d{4}-\d{2}-\d{2}/.test(lead.nextFollowUp));
  if (!hasDate) return false;
  return (
    lead.status === 'Proposta Enviada' ||
    lead.status === 'Agendados' ||
    Boolean(lead.meetingTime?.trim()) ||
    Boolean(lead.meetingUrl?.trim())
  );
}

export function isLeadCallReturnDue(
  lead: Lead,
  referenceDate: Date = new Date()
): boolean {
  if (lead.status === 'Fechado (Ganho)' || lead.status === 'Perdido') {
    return false;
  }
  if (!lead.nextCallDate || !/^\d{4}-\d{2}-\d{2}/.test(lead.nextCallDate)) {
    return false;
  }
  const todayStr = getTodayIsoDate(referenceDate);
  const dateStr = lead.nextCallDate.slice(0, 10);
  if (dateStr < todayStr) return true;
  if (dateStr > todayStr) return false;
  const timeStr = (lead.nextCallTime || '').trim();
  if (/^\d{2}:\d{2}$/.test(timeStr)) {
    const nowHHmm = `${String(referenceDate.getHours()).padStart(2, '0')}:${String(
      referenceDate.getMinutes()
    ).padStart(2, '0')}`;
    return timeStr <= nowHHmm || dateStr === todayStr;
  }
  return true;
}

export function getCallReturnDueCount(
  leads: Lead[],
  referenceDate: Date = new Date()
): number {
  let count = 0;
  for (const lead of leads) {
    if (isLeadCallReturnDue(lead, referenceDate)) {
      count += 1;
    }
  }
  return count;
}

export function isLeadPendingPrototypeForMeeting(lead: Lead): boolean {
  if (!isScheduledMeetingLead(lead)) return false;
  return (lead.prototypeStatus || 'pending') !== 'ready';
}

export function getMeetingRadarSummary(
  leads: Lead[],
  referenceDate: Date = new Date()
): MeetingRadarSummary {
  const todayStr = getTodayIsoDate(referenceDate);
  const todayDate = new Date(`${todayStr}T00:00:00`);
  const tomorrowDate = new Date(todayDate);
  tomorrowDate.setDate(todayDate.getDate() + 1);
  const tomorrowStr = getTodayIsoDate(tomorrowDate);
  const weekEndDate = new Date(todayDate);
  weekEndDate.setDate(todayDate.getDate() + 7);
  const weekEndStr = getTodayIsoDate(weekEndDate);

  const items: ScheduledMeetingItem[] = leads
    .filter(isScheduledMeetingLead)
    .map((lead) => {
      const dateStr = lead.nextFollowUp.slice(0, 10);
      const timeStr = (lead.meetingTime || '').trim();
      let bucket: AgendaBucket = 'later';
      if (dateStr < todayStr) bucket = 'overdue';
      else if (dateStr === todayStr) bucket = 'today';
      else if (dateStr === tomorrowStr) bucket = 'tomorrow';
      else if (dateStr <= weekEndStr) bucket = 'week';

      return { lead, bucket, dateStr, timeStr };
    })
    .sort((a, b) => {
      if (a.dateStr !== b.dateStr) return a.dateStr.localeCompare(b.dateStr);
      const timeA = a.timeStr || '23:59';
      const timeB = b.timeStr || '23:59';
      if (timeA !== timeB) return timeA.localeCompare(timeB);
      return a.lead.companyName.localeCompare(b.lead.companyName);
    });

  const upcomingItems = items.filter((item) => item.dateStr >= todayStr);
  const nextMeeting = upcomingItems[0] ?? items[0] ?? null;

  const pendingPrototypeLeads = items
    .map((i) => i.lead)
    .filter((lead) => (lead.prototypeStatus || 'pending') !== 'ready');

  const bucketMeta: { bucket: AgendaBucket; label: string }[] = [
    { bucket: 'overdue', label: 'Em atraso' },
    { bucket: 'today', label: 'Hoje' },
    { bucket: 'tomorrow', label: 'Amanhã' },
    { bucket: 'week', label: 'Esta semana' },
    { bucket: 'later', label: 'Próximas semanas' },
  ];

  const agendaGroups = bucketMeta
    .map((meta) => ({
      ...meta,
      items: items.filter((item) => item.bucket === meta.bucket),
    }))
    .filter((group) => group.items.length > 0);

  return {
    scheduledMeetings: items,
    nextMeeting,
    pendingPrototypeLeads,
    pendingPrototypeCount: pendingPrototypeLeads.length,
    agendaGroups,
  };
}

export type AgendaQuickFilter = 'all' | 'overdue' | 'today_tomorrow' | 'missing_model';

export interface AgendaQuickCounts {
  all: number;
  overdue: number;
  todayTomorrow: number;
  missingModel: number;
}

export function getAgendaQuickCounts(items: ScheduledMeetingItem[]): AgendaQuickCounts {
  let overdue = 0;
  let todayTomorrow = 0;
  let missingModel = 0;

  for (const item of items) {
    if (item.bucket === 'overdue') overdue += 1;
    if (item.bucket === 'today' || item.bucket === 'tomorrow') todayTomorrow += 1;
    if ((item.lead.prototypeStatus || 'pending') !== 'ready') missingModel += 1;
  }

  return {
    all: items.length,
    overdue,
    todayTomorrow,
    missingModel,
  };
}

export function filterAgendaItems(
  items: ScheduledMeetingItem[],
  options: { quickFilter: AgendaQuickFilter; search: string; prototypeStatus?: string }
): ScheduledMeetingItem[] {
  const q = options.search.trim().toLowerCase();
  const protoFilter = options.prototypeStatus || 'all';

  return items.filter((item) => {
    const proto = item.lead.prototypeStatus || 'pending';
    if (protoFilter !== 'all' && proto !== protoFilter) {
      return false;
    }

    if (options.quickFilter === 'overdue' && item.bucket !== 'overdue') {
      return false;
    }
    if (
      options.quickFilter === 'today_tomorrow' &&
      item.bucket !== 'today' &&
      item.bucket !== 'tomorrow'
    ) {
      return false;
    }
    if (options.quickFilter === 'missing_model' && proto === 'ready') {
      return false;
    }

    if (q) {
      const haystack = [
        item.lead.companyName,
        item.lead.contactName,
        item.lead.niche,
        item.lead.websiteOrSocial,
        item.lead.owner,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

export type SmartAgendaGroupKey = 'overdue' | 'today' | 'week' | 'later';

export interface SmartAgendaGroup {
  key: SmartAgendaGroupKey;
  label: string;
  items: ScheduledMeetingItem[];
}

export function buildSmartAgendaGroups(items: ScheduledMeetingItem[]): SmartAgendaGroup[] {
  const groups: SmartAgendaGroup[] = [
    {
      key: 'overdue',
      label: '🔴 Em Atraso / Reagendar',
      items: items.filter((item) => item.bucket === 'overdue'),
    },
    {
      key: 'today',
      label: '🔥 Hoje',
      items: items.filter((item) => item.bucket === 'today'),
    },
    {
      key: 'week',
      label: '📅 Esta Semana',
      items: items.filter((item) => item.bucket === 'tomorrow' || item.bucket === 'week'),
    },
    {
      key: 'later',
      label: '🗓️ Próximas Semanas',
      items: items.filter((item) => item.bucket === 'later'),
    },
  ];

  return groups.filter((group) => group.items.length > 0);
}

export type AgendaEntryType = 'meeting' | 'call_return';
export type AgendaTypeFilter = 'all' | AgendaEntryType;

export interface UnifiedAgendaItem {
  key: string;
  entryType: AgendaEntryType;
  sourceField: 'nextFollowUp' | 'nextCallDate';
  lead: Lead;
  assignedPartner: string;
  bucket: AgendaBucket;
  dateStr: string;
  timeStr: string;
  note: string;
}

export function getEffectiveFollowUpOwner(
  lead: Pick<Lead, 'followUpOwner' | 'owner'>,
  fallbackOwner: string = 'Cláudio'
): string {
  return (lead.followUpOwner || '').trim() || (lead.owner || '').trim() || fallbackOwner;
}

export interface UnifiedAgendaCounts {
  all: number;
  meetings: number;
  callReturns: number;
  overdue: number;
  todayTomorrow: number;
  missingModel: number;
}

export interface SmartUnifiedAgendaGroup {
  key: SmartAgendaGroupKey;
  label: string;
  items: UnifiedAgendaItem[];
}

function classifyAgendaBucket(
  dateStr: string,
  todayStr: string,
  tomorrowStr: string,
  weekEndStr: string
): AgendaBucket {
  if (dateStr < todayStr) return 'overdue';
  if (dateStr === todayStr) return 'today';
  if (dateStr === tomorrowStr) return 'tomorrow';
  if (dateStr <= weekEndStr) return 'week';
  return 'later';
}

export function getUnifiedAgendaItems(
  leads: Lead[],
  referenceDate: Date = new Date()
): UnifiedAgendaItem[] {
  const todayStr = getTodayIsoDate(referenceDate);
  const todayDate = new Date(`${todayStr}T00:00:00`);
  const tomorrowDate = new Date(todayDate);
  tomorrowDate.setDate(todayDate.getDate() + 1);
  const tomorrowStr = getTodayIsoDate(tomorrowDate);
  const weekEndDate = new Date(todayDate);
  weekEndDate.setDate(todayDate.getDate() + 7);
  const weekEndStr = getTodayIsoDate(weekEndDate);

  const items: UnifiedAgendaItem[] = [];

  for (const lead of leads) {
    if (lead.status === 'Fechado (Ganho)' || lead.status === 'Perdido') {
      continue;
    }

    const assignedPartner = getEffectiveFollowUpOwner(lead);
    const isMeeting = isScheduledMeetingLead(lead);
    if (isMeeting) {
      const dateStr = lead.nextFollowUp.slice(0, 10);
      items.push({
        key: `${lead.id}:meeting`,
        entryType: 'meeting',
        sourceField: 'nextFollowUp',
        lead,
        assignedPartner,
        bucket: classifyAgendaBucket(dateStr, todayStr, tomorrowStr, weekEndStr),
        dateStr,
        timeStr: (lead.meetingTime || '').trim(),
        note: '',
      });
    }

    const hasNextCallDate = Boolean(
      lead.nextCallDate && /^\d{4}-\d{2}-\d{2}/.test(lead.nextCallDate)
    );
    const hasFollowUpDate = Boolean(
      lead.nextFollowUp && /^\d{4}-\d{2}-\d{2}/.test(lead.nextFollowUp)
    );

    if (hasNextCallDate) {
      const dateStr = lead.nextCallDate!.slice(0, 10);
      items.push({
        key: `${lead.id}:call_return`,
        entryType: 'call_return',
        sourceField: 'nextCallDate',
        lead,
        assignedPartner,
        bucket: classifyAgendaBucket(dateStr, todayStr, tomorrowStr, weekEndStr),
        dateStr,
        timeStr: (lead.nextCallTime || '').trim(),
        note: (lead.nextCallNote || '').trim(),
      });
    } else if (!isMeeting && hasFollowUpDate) {
      const dateStr = lead.nextFollowUp.slice(0, 10);
      items.push({
        key: `${lead.id}:call_return`,
        entryType: 'call_return',
        sourceField: 'nextFollowUp',
        lead,
        assignedPartner,
        bucket: classifyAgendaBucket(dateStr, todayStr, tomorrowStr, weekEndStr),
        dateStr,
        timeStr: (lead.nextCallTime || '').trim(),
        note: (lead.nextCallNote || '').trim(),
      });
    }
  }

  return items.sort((a, b) => {
    if (a.dateStr !== b.dateStr) return a.dateStr.localeCompare(b.dateStr);
    const timeA = a.timeStr || '23:59';
    const timeB = b.timeStr || '23:59';
    if (timeA !== timeB) return timeA.localeCompare(timeB);
    if (a.entryType !== b.entryType) {
      return a.entryType === 'meeting' ? -1 : 1;
    }
    return a.lead.companyName.localeCompare(b.lead.companyName);
  });
}

export function getUnifiedAgendaCounts(items: UnifiedAgendaItem[]): UnifiedAgendaCounts {
  let meetings = 0;
  let callReturns = 0;
  let overdue = 0;
  let todayTomorrow = 0;
  let missingModel = 0;

  for (const item of items) {
    if (item.entryType === 'meeting') {
      meetings += 1;
      if ((item.lead.prototypeStatus || 'pending') !== 'ready') {
        missingModel += 1;
      }
    } else {
      callReturns += 1;
    }
    if (item.bucket === 'overdue') overdue += 1;
    if (item.bucket === 'today' || item.bucket === 'tomorrow') todayTomorrow += 1;
  }

  return {
    all: items.length,
    meetings,
    callReturns,
    overdue,
    todayTomorrow,
    missingModel,
  };
}

export function filterUnifiedAgendaItems(
  items: UnifiedAgendaItem[],
  options: {
    typeFilter?: AgendaTypeFilter;
    quickFilter: AgendaQuickFilter;
    search: string;
    prototypeStatus?: string;
  }
): UnifiedAgendaItem[] {
  const q = options.search.trim().toLowerCase();
  const protoFilter = options.prototypeStatus || 'all';
  const typeFilter = options.typeFilter || 'all';

  return items.filter((item) => {
    if (typeFilter !== 'all' && item.entryType !== typeFilter) {
      return false;
    }

    const proto = item.lead.prototypeStatus || 'pending';
    if (protoFilter !== 'all') {
      if (item.entryType !== 'meeting' || proto !== protoFilter) {
        return false;
      }
    }

    if (options.quickFilter === 'overdue' && item.bucket !== 'overdue') {
      return false;
    }
    if (
      options.quickFilter === 'today_tomorrow' &&
      item.bucket !== 'today' &&
      item.bucket !== 'tomorrow'
    ) {
      return false;
    }
    if (
      options.quickFilter === 'missing_model' &&
      (item.entryType !== 'meeting' || proto === 'ready')
    ) {
      return false;
    }

    if (q) {
      const haystack = [
        item.lead.companyName,
        item.lead.contactName,
        item.lead.niche,
        item.lead.websiteOrSocial,
        item.lead.owner,
        item.assignedPartner,
        item.lead.phone,
        item.note,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

export function buildSmartUnifiedAgendaGroups(
  items: UnifiedAgendaItem[]
): SmartUnifiedAgendaGroup[] {
  const groups: SmartUnifiedAgendaGroup[] = [
    {
      key: 'overdue',
      label: '🔴 Em Atraso / Reagendar',
      items: items.filter((item) => item.bucket === 'overdue'),
    },
    {
      key: 'today',
      label: '🔥 Hoje',
      items: items.filter((item) => item.bucket === 'today'),
    },
    {
      key: 'week',
      label: '📅 Esta Semana',
      items: items.filter((item) => item.bucket === 'tomorrow' || item.bucket === 'week'),
    },
    {
      key: 'later',
      label: '🗓️ Próximas Semanas',
      items: items.filter((item) => item.bucket === 'later'),
    },
  ];

  return groups.filter((group) => group.items.length > 0);
}

export function buildCallReturnWhatsAppUrl(lead: Lead, note?: string): string | null {
  const baseUrl = buildWhatsAppUrl(lead.phone);
  if (!baseUrl) return null;

  const contact = lead.contactName?.trim() || lead.companyName?.trim() || 'tudo bem';
  const noteTrimmed = (note || lead.nextCallNote || '').trim();
  const contextPart = noteTrimmed ? ` sobre ${noteTrimmed}` : '';
  const message = `Olá, ${contact}! Tudo bem? Estou entrando em contato conforme combinamos${contextPart} para a ${lead.companyName}.`;
  return `${baseUrl}?text=${encodeURIComponent(message)}`;
}

const WEEKDAYS_PT_SHORT = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'] as const;
const MONTHS_PT_SHORT = [
  'JAN',
  'FEV',
  'MAR',
  'ABR',
  'MAI',
  'JUN',
  'JUL',
  'AGO',
  'SET',
  'OUT',
  'NOV',
  'DEZ',
] as const;

export function formatAgendaDayBadge(
  dateStr: string,
  bucket: AgendaBucket
): { label: string; tone: 'overdue' | 'today' | 'tomorrow' | 'default' } {
  if (bucket === 'today') {
    return { label: 'HOJE', tone: 'today' };
  }
  if (bucket === 'tomorrow') {
    return { label: 'AMANHÃ', tone: 'tomorrow' };
  }

  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    return { label: formatDateBR(dateStr), tone: bucket === 'overdue' ? 'overdue' : 'default' };
  }

  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = match[3];
  const dt = new Date(year, monthIdx, Number(day));
  const weekday = WEEKDAYS_PT_SHORT[dt.getDay()] ?? '';
  const month = MONTHS_PT_SHORT[monthIdx] ?? match[2];

  return {
    label: `${weekday}, ${day} ${month}`,
    tone: bucket === 'overdue' ? 'overdue' : 'default',
  };
}

export function getNextPrototypeStatus(current?: PrototypeStatus): PrototypeStatus {
  if (current === 'pending' || !current) return 'in_progress';
  if (current === 'in_progress') return 'ready';
  return 'pending';
}

export function getAgendaDiagnosticSummary(lead: Lead): string {
  const raw = (lead.websiteOrSocial || '').trim();
  if (raw) return raw;
  const hasSite = Boolean((lead.websiteUrl || '').trim());
  const hasGbp = Boolean((lead.googleBusinessUrl || '').trim());
  if (!hasSite && !hasGbp) return 'Sem site e sem Google Perfil cadastrados';
  if (!hasSite) return 'Sem site cadastrado';
  if (!hasGbp) return 'Sem Google Meu Negócio cadastrado';
  return 'Site e presença digital para auditoria';
}

export interface CardPrimaryStatusBadge {
  kind: 'meeting' | 'overdue' | 'today';
  label: string;
  prototypeTone?: PrototypeStatus;
  prototypeLabel?: string;
}

const PROTOTYPE_CARD_LABELS: Record<PrototypeStatus, string> = {
  pending: '🔴 Pendente',
  in_progress: '🟡 Produção',
  ready: '🟢 Pronto',
};

const PROTOTYPE_OVERDUE_LABELS: Record<PrototypeStatus, string> = {
  pending: 'Pendente',
  in_progress: 'Produção',
  ready: 'Pronto',
};

const DIAGNOSTIC_ACRONYM_MAP: Record<string, string> = {
  gbp: 'GBP',
  seo: 'SEO',
  url: 'URL',
  crm: 'CRM',
  whatsapp: 'WhatsApp',
  google: 'Google',
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
};

export function normalizeDiagnosticDisplay(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';

  const hasLetters = /\p{L}/u.test(trimmed);
  const isAllUpper = hasLetters && trimmed === trimmed.toUpperCase();
  if (!isAllUpper) {
    return trimmed;
  }

  const lowered = trimmed.toLocaleLowerCase('pt-BR');
  const restoredTerms = lowered.replace(/\b([a-zà-ü]+)\b/gi, (word) => {
    return DIAGNOSTIC_ACRONYM_MAP[word.toLowerCase()] ?? word;
  });

  return restoredTerms.replace(
    /^([^a-zA-ZÀ-ÿ]*)([a-zA-ZÀ-ÿ])/,
    (_, prefix: string, firstChar: string) => `${prefix}${firstChar.toLocaleUpperCase('pt-BR')}`
  );
}

export function getOwnerInitial(owner: string): string {
  const trimmed = (owner || '').trim();
  if (!trimmed) return '?';
  return trimmed.charAt(0).toUpperCase();
}

export function formatCompactLeadSubline(lead: Pick<Lead, 'contactName' | 'niche'>): string {
  const decisor = (lead.contactName || '').trim();
  const niche = (lead.niche || '').trim() || 'Outro';
  return decisor ? `${decisor} • ${niche}` : niche;
}

export function getCardPrimaryStatusBadge(
  lead: Lead,
  referenceDate: Date = new Date()
): CardPrimaryStatusBadge | null {
  if (lead.status === 'Fechado (Ganho)' || lead.status === 'Perdido') {
    return null;
  }

  if (isScheduledMeetingLead(lead)) {
    const todayStr = getTodayIsoDate(referenceDate);
    const dateStr = lead.nextFollowUp.slice(0, 10);
    const shortDate = formatDateBR(lead.nextFollowUp).slice(0, 5);
    const prototypeTone: PrototypeStatus = lead.prototypeStatus || 'pending';

    if (dateStr < todayStr) {
      return {
        kind: 'overdue',
        label: `⚠️ ${shortDate} • ${PROTOTYPE_OVERDUE_LABELS[prototypeTone]}`,
        prototypeTone,
        prototypeLabel: PROTOTYPE_CARD_LABELS[prototypeTone],
      };
    }

    const timeLabel = lead.meetingTime?.trim() ? ` ${lead.meetingTime.trim()}` : '';
    return {
      kind: 'meeting',
      label: `📅 ${shortDate}${timeLabel}`,
      prototypeTone,
      prototypeLabel: PROTOTYPE_CARD_LABELS[prototypeTone],
    };
  }

  const urgency = getFollowUpUrgency(lead.nextFollowUp, lead.status, referenceDate);
  if (urgency === 'overdue') {
    const shortDate = formatDateBR(lead.nextFollowUp).slice(0, 5);
    return {
      kind: 'overdue',
      label: `⚠️ ${shortDate} • Atrasado`,
    };
  }
  if (urgency === 'today') {
    return {
      kind: 'today',
      label: '📅 Hoje • Retorno',
    };
  }

  return null;
}

export function normalizeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('@')) {
    return `https://instagram.com/${trimmed.slice(1)}`;
  }
  if (trimmed.includes('.')) {
    return `https://${trimmed}`;
  }
  return null;
}

export function appendDatedNote(
  existingNotes: string,
  entry: string,
  author: string = 'Cláudio',
  date: Date = new Date()
): string {
  const trimmed = entry.trim();
  if (!trimmed) return existingNotes;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const authorTag = author ? ` - ${author}` : '';
  const formattedLine = `[${day}/${month}/${year} ${hours}:${minutes}${authorTag}] ${trimmed}`;
  if (!existingNotes.trim()) return formattedLine;
  return `${formattedLine}\n${existingNotes.trim()}`;
}

export interface LeadFilterOptions {
  search: string;
  owner: string;
  status: string;
  niche: string;
  followUpFilter: string;
  sortBy: string;
  onlyOverdue: boolean;
  onlyCallReturnDue: boolean;
}

function getLeadPriorityKey(
  lead: Lead,
  todayStr: string,
  nowHHmm: string
): { tier: number; subRank: number; sortDate: string; updatedMs: number } {
  const isFinal = lead.status === 'Fechado (Ganho)' || lead.status === 'Perdido';
  const callDate =
    lead.nextCallDate && /^\d{4}-\d{2}-\d{2}/.test(lead.nextCallDate)
      ? lead.nextCallDate.slice(0, 10)
      : '';
  const followDate =
    lead.nextFollowUp && /^\d{4}-\d{2}-\d{2}/.test(lead.nextFollowUp)
      ? lead.nextFollowUp.slice(0, 10)
      : '';

  const callTime = /^\d{2}:\d{2}$/.test((lead.nextCallTime || '').trim())
    ? lead.nextCallTime!.trim()
    : '23:59';
  const meetTime = /^\d{2}:\d{2}$/.test((lead.meetingTime || '').trim())
    ? lead.meetingTime!.trim()
    : '23:59';

  const isCallOverdue =
    !isFinal &&
    Boolean(callDate) &&
    (callDate < todayStr || (callDate === todayStr && callTime !== '23:59' && callTime < nowHHmm));
  const isCallToday = !isFinal && Boolean(callDate) && callDate === todayStr && !isCallOverdue;

  const isFollowOverdue = !isFinal && Boolean(followDate) && followDate < todayStr;
  const isFollowToday = !isFinal && Boolean(followDate) && followDate === todayStr;

  const updatedMs = new Date(lead.updatedAt || lead.createdAt || 0).getTime() || 0;

  if (isCallOverdue || isFollowOverdue) {
    const earliest = [
      isCallOverdue ? `${callDate} ${callTime}` : '9999-99-99 99:99',
      isFollowOverdue ? `${followDate} ${meetTime}` : '9999-99-99 99:99',
    ].sort()[0];
    return { tier: 0, subRank: 0, sortDate: earliest, updatedMs };
  }

  if (isCallToday || isFollowToday) {
    const earliest = [
      isCallToday ? `${callDate} ${callTime}` : '9999-99-99 99:99',
      isFollowToday ? `${followDate} ${meetTime}` : '9999-99-99 99:99',
    ].sort()[0];
    return { tier: 0, subRank: 1, sortDate: earliest, updatedMs };
  }

  const hasZeroContacts =
    (Number(lead.callCount) || 0) === 0 &&
    (!Array.isArray(lead.serviceLogs) || lead.serviceLogs.length === 0);

  if (!isFinal && hasZeroContacts) {
    return { tier: 1, subRank: 0, sortDate: '', updatedMs };
  }

  const futureDates: string[] = [];
  if (!isFinal && callDate > todayStr) futureDates.push(`${callDate} ${callTime}`);
  if (!isFinal && followDate > todayStr) futureDates.push(`${followDate} ${meetTime}`);
  futureDates.sort();

  if (futureDates.length > 0) {
    return { tier: 2, subRank: 0, sortDate: futureDates[0], updatedMs };
  }

  return { tier: 2, subRank: 1, sortDate: '', updatedMs };
}

export function sortLeadsByPriority(
  leads: Lead[],
  referenceDate: Date = new Date()
): Lead[] {
  const todayStr = getTodayIsoDate(referenceDate);
  const nowHHmm = `${String(referenceDate.getHours()).padStart(2, '0')}:${String(
    referenceDate.getMinutes()
  ).padStart(2, '0')}`;

  return [...leads].sort((a, b) => {
    const ka = getLeadPriorityKey(a, todayStr, nowHHmm);
    const kb = getLeadPriorityKey(b, todayStr, nowHHmm);
    if (ka.tier !== kb.tier) return ka.tier - kb.tier;
    if (ka.subRank !== kb.subRank) return ka.subRank - kb.subRank;
    if (ka.sortDate && kb.sortDate && ka.sortDate !== kb.sortDate) {
      return ka.sortDate.localeCompare(kb.sortDate);
    }
    return kb.updatedMs - ka.updatedMs;
  });
}

export function filterLeads(
  leads: Lead[],
  filters: Partial<LeadFilterOptions>,
  referenceDate: Date = new Date()
): Lead[] {
  const q = (filters.search ?? '').trim().toLowerCase();
  const owner = filters.owner ?? 'all';
  const status = filters.status ?? 'all';
  const niche = filters.niche ?? 'all';
  const followUpFilter = filters.followUpFilter ?? 'all';
  const onlyOverdue = Boolean(filters.onlyOverdue);
  const onlyCallReturnDue = Boolean(filters.onlyCallReturnDue);
  const sortBy = filters.sortBy ?? 'recent';

  const filtered = leads.filter((lead) => {
    if (owner !== 'all' && lead.owner !== owner) {
      return false;
    }
    if (status !== 'all' && lead.status !== status) {
      return false;
    }
    if (niche !== 'all' && lead.niche !== niche) {
      return false;
    }
    const urgency = getFollowUpUrgency(lead.nextFollowUp, lead.status, referenceDate);
    if (onlyOverdue && urgency !== 'overdue') {
      return false;
    }
    if (onlyCallReturnDue && !isLeadCallReturnDue(lead, referenceDate)) {
      return false;
    }
    if (followUpFilter === 'overdue' && urgency !== 'overdue') return false;
    if (followUpFilter === 'today' && urgency !== 'today') return false;
    if (followUpFilter === 'upcoming' && urgency !== 'upcoming' && urgency !== 'overdue' && urgency !== 'today') return false;

    if (q) {
      const logsText = (lead.serviceLogs || [])
        .map((log) => `${log.content} ${log.author} ${log.contactType || ''} ${log.targetStatus || ''}`)
        .join(' ');
      const haystack = [
        lead.companyName,
        lead.contactName,
        lead.niche,
        lead.phone,
        lead.websiteOrSocial,
        lead.websiteUrl,
        lead.googleBusinessUrl,
        lead.instagramUrl,
        lead.facebookUrl,
        lead.otherSocialUrl,
        lead.notes,
        lead.owner,
        logsText,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  if (sortBy === 'priority') {
    return sortLeadsByPriority(filtered, referenceDate);
  }

  return filtered.sort((a, b) => {
    if (sortBy === 'valueDesc') {
      return (Number(b.estimatedValue) || 0) - (Number(a.estimatedValue) || 0);
    }
    if (sortBy === 'nameAsc') {
      return a.companyName.localeCompare(b.companyName);
    }
    const dateA = new Date(a.updatedAt || a.createdAt || 0).getTime();
    const dateB = new Date(b.updatedAt || b.createdAt || 0).getTime();
    return dateB - dateA;
  });
}

export interface DashboardMetrics {
  totalLeads: number;
  totalCalls: number;
  negotiatingCount: number;
  negotiatingValue: number;
  wonCount: number;
  wonValue: number;
  conversionRate: number;
  funnelData: { status: LeadStatus; shortLabel: string; count: number; value: number }[];
  ownerData: { owner: string; prospects: number; calls: number; wonValue: number }[];
  upcomingFollowUps: (Lead & { urgency: FollowUpUrgency })[];
}

const SHORT_STATUS_LABELS: Record<LeadStatus, string> = {
  'Para Prospectar': 'Prospectar',
  'Interesse / Conversa': 'Conversa',
  'Agendados': 'Agendados',
  'Proposta Enviada': 'Proposta',
  'Fechado (Ganho)': 'Ganho',
  'Perdido': 'Perdido',
};

export function computeDashboardMetrics(
  leads: Lead[],
  teamMembers: [string, string],
  referenceDate: Date = new Date()
): DashboardMetrics {
  const totalLeads = leads.length;
  const totalCalls = leads.reduce((sum, l) => sum + (Number(l.callCount) || 0), 0);

  const negotiatingLeads = leads.filter((l) => l.status === 'Proposta Enviada');
  const negotiatingCount = negotiatingLeads.length;
  const negotiatingValue = negotiatingLeads.reduce((sum, l) => sum + (Number(l.estimatedValue) || 0), 0);

  const wonLeads = leads.filter((l) => l.status === 'Fechado (Ganho)');
  const wonCount = wonLeads.length;
  const wonValue = wonLeads.reduce((sum, l) => sum + (Number(l.estimatedValue) || 0), 0);
  const conversionRate = totalLeads > 0 ? Math.round((wonCount / totalLeads) * 1000) / 10 : 0;

  const funnelData = LEAD_STATUSES.map((status) => {
    const matching = leads.filter((l) => l.status === status);
    return {
      status,
      shortLabel: SHORT_STATUS_LABELS[status],
      count: matching.length,
      value: matching.reduce((sum, l) => sum + (Number(l.estimatedValue) || 0), 0),
    };
  });

  const ownerNames = Array.from(
    new Set([...teamMembers, ...leads.map((l) => l.owner).filter(Boolean)])
  );

  const ownerData = ownerNames.map((owner) => {
    const memberLeads = leads.filter((l) => l.owner === owner);
    return {
      owner,
      prospects: memberLeads.length,
      calls: memberLeads.reduce((sum, l) => sum + (Number(l.callCount) || 0), 0),
      wonValue: memberLeads
        .filter((l) => l.status === 'Fechado (Ganho)')
        .reduce((sum, l) => sum + (Number(l.estimatedValue) || 0), 0),
    };
  });

  const upcomingFollowUps = leads
    .map((lead) => ({
      ...lead,
      urgency: getFollowUpUrgency(lead.nextFollowUp, lead.status, referenceDate),
    }))
    .filter((item) => item.urgency === 'overdue' || item.urgency === 'today' || item.urgency === 'upcoming')
    .sort((a, b) => a.nextFollowUp.localeCompare(b.nextFollowUp));

  return {
    totalLeads,
    totalCalls,
    negotiatingCount,
    negotiatingValue,
    wonCount,
    wonValue,
    conversionRate,
    funnelData,
    ownerData,
    upcomingFollowUps,
  };
}

export function generateCsvContent(leads: Lead[]): string {
  const headers = [
    'ID',
    'Empresa',
    'Decisor',
    'Telefone',
    'Resumo Presenca Digital',
    'URL do Site',
    'Google Meu Negocio',
    'Instagram',
    'Facebook',
    'Outras Midias',
    'Nicho',
    'Etapa',
    'Responsavel',
    'Ligacoes',
    'Valor Estimado (R$)',
    'Proximo Follow-up',
    'Observacoes',
    'Registros de Atendimento',
    'Criado em',
    'Atualizado em',
  ];

  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    const escaped = str.replace(/"/g, '""');
    return `"${escaped}"`;
  };

  const formatLogsForCsv = (logs?: ServiceLog[]) =>
    (logs || [])
      .map((log) => {
        const meta = [log.timestamp, log.contactType, log.author, log.targetStatus]
          .filter(Boolean)
          .join(' | ');
        return `[${meta}] ${log.content}`;
      })
      .join(' || ');

  const rows = leads.map((l) =>
    [
      l.id,
      l.companyName,
      l.contactName,
      l.phone,
      l.websiteOrSocial,
      l.websiteUrl,
      l.googleBusinessUrl,
      l.instagramUrl,
      l.facebookUrl,
      l.otherSocialUrl,
      l.niche,
      l.status,
      l.owner,
      l.callCount,
      l.estimatedValue,
      l.nextFollowUp,
      l.notes,
      formatLogsForCsv(l.serviceLogs),
      l.createdAt,
      l.updatedAt,
    ]
      .map(escapeCell)
      .join(';')
  );

  return '\uFEFF' + [headers.map(escapeCell).join(';'), ...rows].join('\n');
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `lead-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

const VALID_CONTACT_TYPES = new Set(['Ligação', 'WhatsApp', 'Pessoal']);

export function normalizeLeadStatus(rawStatus: unknown): LeadStatus {
  const statusStr = String(rawStatus ?? '').trim();
  if (statusStr === 'Contato Feito') {
    return 'Agendados';
  }
  if (statusStr === 'Reunião / Proposta') {
    return 'Proposta Enviada';
  }
  return (LEAD_STATUSES as readonly string[]).includes(statusStr)
    ? (statusStr as LeadStatus)
    : 'Para Prospectar';
}

function normalizeServiceLogItem(rawItem: unknown, fallbackOwner: string): ServiceLog | null {
  if (typeof rawItem === 'string') {
    const trimmed = rawItem.trim();
    if (!trimmed) return null;
    return {
      id: generateUuid(),
      timestamp: new Date().toLocaleString('pt-BR'),
      author: fallbackOwner,
      content: trimmed,
    };
  }
  if (!rawItem || typeof rawItem !== 'object') return null;
  const item = rawItem as Record<string, unknown>;
  const content = String(item.content ?? item.note ?? item.outcome ?? item.text ?? '').trim();
  if (!content) return null;

  const rawContactType = String(item.contactType ?? item.channel ?? '').trim();
  const normalizedChannel =
    rawContactType === 'Presencial' ? 'Pessoal' : rawContactType;
  const contactType = VALID_CONTACT_TYPES.has(normalizedChannel)
    ? (normalizedChannel as ServiceLog['contactType'])
    : undefined;

  const rawTargetStatus = String(item.targetStatus ?? item.stageAfter ?? '').trim();
  const mappedTargetStatus =
    rawTargetStatus === 'Contato Feito'
      ? 'Agendados'
      : rawTargetStatus === 'Reunião / Proposta'
        ? 'Proposta Enviada'
        : rawTargetStatus;
  const targetStatus = (LEAD_STATUSES as readonly string[]).includes(mappedTargetStatus)
    ? (mappedTargetStatus as LeadStatus)
    : undefined;

  const rawScheduledBadge =
    typeof item.scheduledBadge === 'string' && item.scheduledBadge.trim()
      ? item.scheduledBadge.trim()
      : undefined;

  let timestamp = String(item.timestamp ?? '').trim();
  if (!timestamp) {
    const rawDatePart = String(item.date ?? '').trim();
    const isoDateMatch = rawDatePart.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const datePart = isoDateMatch
      ? `${isoDateMatch[3]}/${isoDateMatch[2]}/${isoDateMatch[1]}`
      : rawDatePart;
    const timePart = String(item.time ?? '').trim();
    if (datePart && timePart) {
      timestamp = `${datePart} ${timePart}`;
    } else if (datePart) {
      timestamp = datePart;
    } else {
      timestamp = new Date().toLocaleString('pt-BR');
    }
  }

  const author = String(item.author ?? item.operator ?? fallbackOwner).trim() || fallbackOwner;

  return {
    id: String(item.id || generateUuid()),
    timestamp,
    author,
    content,
    ...(contactType ? { contactType } : {}),
    ...(targetStatus ? { targetStatus } : {}),
    ...(rawScheduledBadge ? { scheduledBadge: rawScheduledBadge } : {}),
  };
}

export function parseServiceLogsValue(rawValue: unknown, fallbackOwner: string): ServiceLog[] {
  if (Array.isArray(rawValue)) {
    return rawValue
      .map((item) => normalizeServiceLogItem(item, fallbackOwner))
      .filter((item): item is ServiceLog => item !== null);
  }
  if (typeof rawValue === 'string' && rawValue.trim()) {
    const trimmed = rawValue.trim();
    try {
      let parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === 'string' && parsed.trim()) {
        parsed = JSON.parse(parsed);
      }
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => normalizeServiceLogItem(item, fallbackOwner))
          .filter((item): item is ServiceLog => item !== null);
      }
      if (parsed && typeof parsed === 'object') {
        const single = normalizeServiceLogItem(parsed, fallbackOwner);
        return single ? [single] : [];
      }
    } catch {
      // Ignore legacy "[object Object]" placeholder strings so corrupted cells don't show garbage
      if (/^\[object Object\]/i.test(trimmed)) {
        return [];
      }
      // Support legacy plain-text logs stored in a historico/serviceLogs column
      if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) {
        const legacyLines = trimmed
          .split(/\r?\n|\s*\|\|\s*/)
          .map((line) => line.trim())
          .filter(Boolean);
        if (legacyLines.length > 0) {
          return legacyLines
            .map((line) => normalizeServiceLogItem(line, fallbackOwner))
            .filter((item): item is ServiceLog => item !== null);
        }
      }
      return [];
    }
  }
  return [];
}

const VALID_MEETING_FORMATS = new Set<string>(['Online / Meet', 'Presencial', 'WhatsApp Vídeo']);
const VALID_PROTOTYPE_STATUSES = new Set<string>(['pending', 'in_progress', 'ready']);

export function normalizeMeetingFormat(raw: unknown): MeetingFormat {
  const val = String(raw ?? '').trim();
  return VALID_MEETING_FORMATS.has(val) ? (val as MeetingFormat) : 'Online / Meet';
}

export function normalizePrototypeStatus(raw: unknown): PrototypeStatus {
  const val = String(raw ?? '').trim();
  return VALID_PROTOTYPE_STATUSES.has(val) ? (val as PrototypeStatus) : 'pending';
}

export function normalizePrototypeChecklist(raw: unknown): PrototypeChecklist {
  let obj: Record<string, unknown> | null = null;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    obj = raw as Record<string, unknown>;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        obj = parsed as Record<string, unknown>;
      }
    } catch {
      obj = null;
    }
  }
  if (!obj) {
    return { ...DEFAULT_PROTOTYPE_CHECKLIST };
  }
  return {
    auditedSiteGbp: Boolean(obj.auditedSiteGbp),
    adaptedToNiche: Boolean(obj.adaptedToNiche),
    testedMobile: Boolean(obj.testedMobile),
  };
}

export type CallReturnUrgency = 'overdue' | 'today' | 'future';

export interface CallReturnBadgeInfo {
  urgency: CallReturnUrgency;
  isOverdue: boolean;
  label: string;
}

export function getCallReturnBadge(
  lead: Lead,
  referenceDate: Date = new Date()
): CallReturnBadgeInfo | null {
  if (
    !lead.nextCallDate ||
    !/^\d{4}-\d{2}-\d{2}/.test(lead.nextCallDate) ||
    isScheduledMeetingLead(lead) ||
    lead.status === 'Fechado (Ganho)' ||
    lead.status === 'Perdido'
  ) {
    return null;
  }

  const todayStr = getTodayIsoDate(referenceDate);
  const dateStr = lead.nextCallDate.slice(0, 10);
  const shortDate = formatDateBR(lead.nextCallDate).slice(0, 5);
  const rawTime = lead.nextCallTime?.trim() || '';
  const timePart = rawTime ? ` ${rawTime}` : '';
  const notePart = lead.nextCallNote?.trim() ? ` • ${lead.nextCallNote.trim()}` : '';

  const nowHHmm = `${String(referenceDate.getHours()).padStart(2, '0')}:${String(
    referenceDate.getMinutes()
  ).padStart(2, '0')}`;
  const isSameDayPastTime =
    dateStr === todayStr && /^\d{2}:\d{2}$/.test(rawTime) && rawTime < nowHHmm;

  if (dateStr < todayStr || isSameDayPastTime) {
    return {
      urgency: 'overdue',
      isOverdue: true,
      label: `⚠️ Retorno Atrasado: ${shortDate}${timePart}`,
    };
  }

  if (dateStr === todayStr) {
    return {
      urgency: 'today',
      isOverdue: false,
      label: rawTime ? `🔥 Retorno Hoje: ${rawTime}` : `🔥 Retorno Hoje${notePart}`,
    };
  }

  return {
    urgency: 'future',
    isOverdue: false,
    label: `📞 Retorno: ${shortDate}${timePart}${notePart}`,
  };
}

export interface CardProposalContractBadge {
  kind: 'proposal' | 'contract_sent' | 'signed';
  label: string;
  badgeClass: string;
}

export function getCardProposalContractBadge(
  lead: Pick<Lead, 'status' | 'contractStatus' | 'contractUrl'>,
  hasSavedQuote: boolean = false
): CardProposalContractBadge | null {
  if (lead.contractStatus === 'signed') {
    return {
      kind: 'signed',
      label: '✅ Contrato Assinado',
      badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200',
    };
  }
  if (lead.contractStatus === 'contract_generated' || Boolean(lead.contractUrl?.trim())) {
    return {
      kind: 'contract_sent',
      label: '✍️ Contrato Enviado',
      badgeClass: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200',
    };
  }
  if (
    lead.contractStatus === 'awaiting_acceptance' ||
    lead.status === 'Proposta Enviada' ||
    hasSavedQuote
  ) {
    return {
      kind: 'proposal',
      label: '📄 Proposta',
      badgeClass: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200',
    };
  }
  return null;
}

export interface LastContactInfo {
  dateLabel: string;
  fullDateLabel: string;
  timeLabel: string;
  author: string;
  contactType?: ServiceLog['contactType'];
  compactLabel: string;
}

interface ParsedLogTimestamp {
  epochMs: number | null;
  dateLabel: string;
  fullDateLabel: string;
  timeLabel: string;
}

function parseServiceLogTimestamp(raw: string): ParsedLogTimestamp {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { epochMs: null, dateLabel: '', fullDateLabel: '', timeLabel: '' };
  }

  // Matches "DD/MM/YYYY HH:mm", "DD/MM/YYYY, HH:mm:ss", or "DD/MM/YYYY"
  const brMatch = trimmed.match(
    /^(\d{2})\/(\d{2})\/(\d{4})(?:[,\s]+(\d{2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (brMatch) {
    const day = brMatch[1];
    const month = brMatch[2];
    const year = brMatch[3];
    const hour = brMatch[4] ?? '';
    const minute = brMatch[5] ?? '';
    const second = brMatch[6] ?? '00';
    const dt = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      hour ? Number(hour) : 0,
      minute ? Number(minute) : 0,
      Number(second)
    );
    const epochMs = Number.isNaN(dt.getTime()) ? null : dt.getTime();
    return {
      epochMs,
      dateLabel: `${day}/${month}`,
      fullDateLabel: `${day}/${month}/${year}`,
      timeLabel: hour && minute ? `${hour}:${minute}` : '',
    };
  }

  // Matches "YYYY-MM-DD HH:mm" or "YYYY-MM-DD"
  const isoMatch = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T\s]+(\d{2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (isoMatch) {
    const year = isoMatch[1];
    const month = isoMatch[2];
    const day = isoMatch[3];
    const hour = isoMatch[4] ?? '';
    const minute = isoMatch[5] ?? '';
    const second = isoMatch[6] ?? '00';
    const dt = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      hour ? Number(hour) : 0,
      minute ? Number(minute) : 0,
      Number(second)
    );
    const epochMs = Number.isNaN(dt.getTime()) ? null : dt.getTime();
    return {
      epochMs,
      dateLabel: `${day}/${month}`,
      fullDateLabel: `${day}/${month}/${year}`,
      timeLabel: hour && minute ? `${hour}:${minute}` : '',
    };
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const day = String(parsed.getDate()).padStart(2, '0');
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const year = String(parsed.getFullYear());
    const hour = String(parsed.getHours()).padStart(2, '0');
    const minute = String(parsed.getMinutes()).padStart(2, '0');
    return {
      epochMs: parsed.getTime(),
      dateLabel: `${day}/${month}`,
      fullDateLabel: `${day}/${month}/${year}`,
      timeLabel: `${hour}:${minute}`,
    };
  }

  return {
    epochMs: null,
    dateLabel: trimmed.slice(0, 10),
    fullDateLabel: trimmed,
    timeLabel: '',
  };
}

function extractLatestDatedNoteContact(notes: string): {
  parsed: ParsedLogTimestamp;
  author: string;
} | null {
  const trimmed = (notes || '').trim();
  if (!trimmed) return null;
  const match = trimmed.match(
    /\[(\d{2}\/\d{2}\/\d{4}(?:\s+\d{2}:\d{2})?)\s*-\s*([^\]]+)\]/
  );
  if (!match) return null;
  const parsed = parseServiceLogTimestamp(match[1]);
  const author = match[2].trim();
  if (!parsed.dateLabel || !author) return null;
  return { parsed, author };
}

export function getLastContactInfo(lead: Lead): LastContactInfo | null {
  const logs = Array.isArray(lead.serviceLogs) ? lead.serviceLogs : [];
  if (logs.length > 0) {
    let latestLog = logs[0];
    let latestParsed = parseServiceLogTimestamp(latestLog.timestamp);

    for (let i = 1; i < logs.length; i += 1) {
      const candidate = logs[i];
      const candidateParsed = parseServiceLogTimestamp(candidate.timestamp);
      if (
        candidateParsed.epochMs !== null &&
        (latestParsed.epochMs === null || candidateParsed.epochMs > latestParsed.epochMs)
      ) {
        latestLog = candidate;
        latestParsed = candidateParsed;
      }
    }

    const author = (latestLog.author || lead.owner || 'Não informado').trim();
    const datePart = latestParsed.dateLabel || '—';
    const timePart = latestParsed.timeLabel ? ` ${latestParsed.timeLabel}` : '';
    const compactLabel = `${datePart}${timePart} • ${author}`;

    return {
      dateLabel: datePart,
      fullDateLabel: latestParsed.fullDateLabel || datePart,
      timeLabel: latestParsed.timeLabel,
      author,
      contactType: latestLog.contactType,
      compactLabel,
    };
  }

  // Fallback for leads with recorded calls (callCount > 0) whose serviceLogs array is empty
  if ((Number(lead.callCount) || 0) > 0) {
    const datedNote = extractLatestDatedNoteContact(lead.notes);
    if (datedNote) {
      const { parsed, author } = datedNote;
      const timePart = parsed.timeLabel ? ` ${parsed.timeLabel}` : '';
      return {
        dateLabel: parsed.dateLabel,
        fullDateLabel: parsed.fullDateLabel || parsed.dateLabel,
        timeLabel: parsed.timeLabel,
        author,
        contactType: 'Ligação',
        compactLabel: `${parsed.dateLabel}${timePart} • ${author}`,
      };
    }

    const timestampParsed = parseServiceLogTimestamp(lead.updatedAt || lead.createdAt || '');
    const author = (lead.owner || 'Não informado').trim();
    const datePart = timestampParsed.dateLabel || '—';
    const timePart = timestampParsed.timeLabel ? ` ${timestampParsed.timeLabel}` : '';
    return {
      dateLabel: datePart,
      fullDateLabel: timestampParsed.fullDateLabel || datePart,
      timeLabel: timestampParsed.timeLabel,
      author,
      contactType: 'Ligação',
      compactLabel: `${datePart}${timePart} • ${author}`,
    };
  }

  return null;
}

export function normalizeCustomLinks(raw: unknown): CustomLeadLink[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed;
      }
    } catch {
      return [];
    }
  }
  const result: CustomLeadLink[] = [];
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const label = String(obj.label ?? '').trim();
    const url = String(obj.url ?? '').trim();
    if (!label && !url) continue;
    result.push({
      id: String(obj.id || generateUuid()),
      label: label || 'Link',
      url,
    });
  }
  return result;
}

export function normalizeLead(raw: unknown, fallbackOwner: string = 'Cláudio'): Lead {
  if (!raw || typeof raw !== 'object') {
    return normalizeLeadFromRemote({}, fallbackOwner);
  }
  return normalizeLeadFromRemote(raw as Record<string, unknown>, fallbackOwner);
}

export const SERVICE_LOGS_REMOTE_ALIASES = [
  'serviceLogs',
  'history_json',
  'history',
  'historico',
  'historico_json',
  'interactions',
  'logs',
] as const;

function buildLowercaseFieldMap(raw: Record<string, unknown>): Map<string, unknown> {
  const map = new Map<string, unknown>();
  for (const [key, val] of Object.entries(raw)) {
    const lower = key.trim().toLowerCase();
    if (!map.has(lower)) {
      map.set(lower, val);
    }
  }
  return map;
}

function getRemoteField(
  raw: Record<string, unknown>,
  lowerMap: Map<string, unknown>,
  aliases: readonly string[]
): unknown {
  for (const alias of aliases) {
    if (Object.prototype.hasOwnProperty.call(raw, alias) && raw[alias] !== undefined) {
      const val = raw[alias];
      if (val !== '' && val !== null) return val;
    }
  }
  for (const alias of aliases) {
    const val = lowerMap.get(alias.toLowerCase());
    if (val !== undefined && val !== '' && val !== null) {
      return val;
    }
  }
  for (const alias of aliases) {
    if (Object.prototype.hasOwnProperty.call(raw, alias) && raw[alias] !== undefined) {
      return raw[alias];
    }
    const val = lowerMap.get(alias.toLowerCase());
    if (val !== undefined) return val;
  }
  return undefined;
}

export function extractRawServiceLogsField(raw: Record<string, unknown>): {
  hasColumn: boolean;
  value: unknown;
} {
  const lowerMap = buildLowercaseFieldMap(raw);
  for (const alias of SERVICE_LOGS_REMOTE_ALIASES) {
    if (Object.prototype.hasOwnProperty.call(raw, alias)) {
      const val = raw[alias];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return { hasColumn: true, value: val };
      }
    }
    const lowerVal = lowerMap.get(alias.toLowerCase());
    if (lowerVal !== undefined && lowerVal !== null && String(lowerVal).trim() !== '') {
      return { hasColumn: true, value: lowerVal };
    }
  }
  for (const alias of SERVICE_LOGS_REMOTE_ALIASES) {
    if (Object.prototype.hasOwnProperty.call(raw, alias) || lowerMap.has(alias.toLowerCase())) {
      return {
        hasColumn: true,
        value: raw[alias] ?? lowerMap.get(alias.toLowerCase()),
      };
    }
  }
  return { hasColumn: false, value: undefined };
}

export function normalizeLeadFromRemote(raw: Record<string, unknown>, fallbackOwner: string): Lead {
  const lowerMap = buildLowercaseFieldMap(raw);
  const f = (...aliases: string[]) => getRemoteField(raw, lowerMap, aliases);

  const validStatus = normalizeLeadStatus(f('status', 'etapa'));

  const rawServiceLogs = extractRawServiceLogsField(raw).value;
  const parsedServiceLogs = mergeServiceLogsById(
    parseServiceLogsValue(rawServiceLogs, fallbackOwner),
    []
  );
  const rawMeetingTime = String(f('meetingTime') ?? '').trim();
  const normalizedMeetingTime = /^\d{1,2}:\d{2}/.test(rawMeetingTime)
    ? rawMeetingTime
        .match(/^(\d{1,2}):(\d{2})/)!
        .slice(1, 3)
        .map((part, idx) => (idx === 0 ? part.padStart(2, '0') : part))
        .join(':')
    : '';
  const rawNextCallTime = String(f('nextCallTime') ?? '').trim();
  const normalizedNextCallTime = /^\d{1,2}:\d{2}/.test(rawNextCallTime)
    ? rawNextCallTime
        .match(/^(\d{1,2}):(\d{2})/)!
        .slice(1, 3)
        .map((part, idx) => (idx === 0 ? part.padStart(2, '0') : part))
        .join(':')
    : rawNextCallTime;

  const rawCallCount = Math.max(0, Number(f('callCount', 'ligacoes', 'ligações')) || 0);

  return {
    id: String(f('id') || generateUuid()),
    createdAt: String(f('createdAt') || new Date().toISOString()),
    updatedAt: String(f('updatedAt') || new Date().toISOString()),
    owner: String(f('owner', 'responsavel', 'responsável') || fallbackOwner),
    companyName: String(f('companyName', 'empresa') || 'Sem nome'),
    contactName: String(f('contactName', 'decisor') || ''),
    phone: String(f('phone', 'telefone', 'whatsapp') || ''),
    websiteOrSocial: String(f('websiteOrSocial', 'diagnosis', 'diagnostico', 'diagnóstico') || ''),
    websiteUrl: String(f('websiteUrl') || ''),
    googleBusinessUrl: String(f('googleBusinessUrl') || ''),
    instagramUrl: String(f('instagramUrl') || ''),
    facebookUrl: String(f('facebookUrl') || ''),
    otherSocialUrl: String(f('otherSocialUrl') || ''),
    customLinks: normalizeCustomLinks(f('customLinks')),
    niche: String(f('niche', 'nicho') || 'Outro'),
    status: validStatus,
    callCount: Math.max(rawCallCount, parsedServiceLogs.length),
    estimatedValue: Math.max(0, Number(f('estimatedValue', 'valor')) || 0),
    nextFollowUp: f('nextFollowUp') ? String(f('nextFollowUp')).slice(0, 10) : '',
    notes: String(f('notes', 'anotacoes', 'anotações', 'observacoes', 'observações', 'briefing') || ''),
    serviceLogs: parsedServiceLogs,
    meetingTime: normalizedMeetingTime,
    meetingFormat: normalizeMeetingFormat(f('meetingFormat')),
    meetingUrl: String(f('meetingUrl') || ''),
    prototypeStatus: normalizePrototypeStatus(f('prototypeStatus')),
    prototypeUrl: String(f('prototypeUrl') || ''),
    prototypeChecklist: normalizePrototypeChecklist(f('prototypeChecklist')),
    nextCallDate: f('nextCallDate') ? String(f('nextCallDate')).slice(0, 10) : '',
    nextCallTime: normalizedNextCallTime,
    nextCallNote: f('nextCallNote') ? String(f('nextCallNote')).trim() : '',
    followUpOwner: f('followUpOwner') ? String(f('followUpOwner')).trim() : '',
    proposalScopes: normalizeProposalScopes(f('proposalScopes')),
    proposalScopeNotes: f('proposalScopeNotes') ? String(f('proposalScopeNotes')).trim() : '',
    proposalMonthlyFee: Math.max(0, Number(f('proposalMonthlyFee')) || 0),
    contractStatus: normalizeContractStatus(f('contractStatus')),
    contractUrl: f('contractUrl') ? String(f('contractUrl')).trim() : '',
    contractDocumentId: f('contractDocumentId') ? String(f('contractDocumentId')).trim() : '',
    contractAcceptedAt: f('contractAcceptedAt') ? String(f('contractAcceptedAt')).trim() : '',
    clientLegalName: f('clientLegalName') ? String(f('clientLegalName')).trim() : '',
    clientTaxId: f('clientTaxId') ? String(f('clientTaxId')).trim() : '',
    clientEmail: f('clientEmail') ? String(f('clientEmail')).trim() : '',
    clientAddress: f('clientAddress') ? String(f('clientAddress')).trim() : '',
  };
}

function buildServiceLogContentSignature(log: ServiceLog): string {
  const ts = (log.timestamp || '').trim().toLowerCase();
  const content = (log.content || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const author = (log.author || '').trim().toLowerCase();
  return `${ts}|${author}|${content}`;
}

export function mergeServiceLogsById(
  primaryLogs: ServiceLog[] | undefined,
  secondaryLogs: ServiceLog[] | undefined,
  deletedLogIds?: ReadonlySet<string>
): ServiceLog[] {
  const seenIds = new Set<string>();
  const seenSignatures = new Set<string>();
  const combined: Array<{ log: ServiceLog; index: number; epochMs: number | null }> = [];

  const pushIfUnique = (log: ServiceLog) => {
    if (!log || deletedLogIds?.has(log.id) || seenIds.has(log.id)) return;
    const sig = buildServiceLogContentSignature(log);
    if (sig && seenSignatures.has(sig)) return;
    seenIds.add(log.id);
    if (sig) seenSignatures.add(sig);
    combined.push({
      log,
      index: combined.length,
      epochMs: parseServiceLogTimestamp(log.timestamp).epochMs,
    });
  };

  for (const log of primaryLogs || []) {
    pushIfUnique(log);
  }

  for (const log of secondaryLogs || []) {
    pushIfUnique(log);
  }

  combined.sort((a, b) => {
    if (a.epochMs !== null && b.epochMs !== null && a.epochMs !== b.epochMs) {
      return b.epochMs - a.epochMs;
    }
    if (a.epochMs !== null && b.epochMs === null) return -1;
    if (a.epochMs === null && b.epochMs !== null) return 1;
    return a.index - b.index;
  });

  return combined.map((entry) => entry.log);
}

export interface MergeRemoteLeadsOptions {
  deletedLogIds?: ReadonlySet<string>;
  unparsedServiceLogIds?: ReadonlySet<string>;
  hasMeetingColumns?: boolean;
  hasNextCallColumns?: boolean;
  hasFollowUpOwnerColumn?: boolean;
  hasProposalColumns?: boolean;
  hasCustomLinksColumn?: boolean;
}

export function mergeRemoteLeads(
  localLeads: Lead[],
  remoteLeads: Lead[],
  hasServiceLogsColumn: boolean,
  options: MergeRemoteLeadsOptions = {}
): Lead[] {
  const {
    deletedLogIds,
    unparsedServiceLogIds,
    hasMeetingColumns = true,
    hasNextCallColumns = true,
    hasFollowUpOwnerColumn = true,
    hasProposalColumns = true,
    hasCustomLinksColumn = true,
  } = options;
  const localById = new Map(localLeads.map((lead) => [lead.id, lead]));

  return remoteLeads.map((remote) => {
    const local = localById.get(remote.id);
    if (!local) {
      const cleanRemoteLogs = mergeServiceLogsById(
        Array.isArray(remote.serviceLogs) ? remote.serviceLogs : [],
        [],
        deletedLogIds
      );
      return {
        ...remote,
        serviceLogs: cleanRemoteLogs,
        callCount: Math.max(Number(remote.callCount) || 0, cleanRemoteLogs.length),
      };
    }

    const localTs = Date.parse(local.updatedAt || '') || 0;
    const remoteTs = Date.parse(remote.updatedAt || '') || 0;
    const localLogs = Array.isArray(local.serviceLogs) ? local.serviceLogs : [];
    const remoteLogs = Array.isArray(remote.serviceLogs) ? remote.serviceLogs : [];
    const remoteWasCorrupted = Boolean(unparsedServiceLogIds?.has(remote.id));

    const preserveLocalMeetingFields = !hasMeetingColumns
      ? {
          meetingTime: local.meetingTime ?? remote.meetingTime ?? '',
          meetingFormat: local.meetingFormat ?? remote.meetingFormat ?? 'Online / Meet',
          meetingUrl: local.meetingUrl ?? remote.meetingUrl ?? '',
          prototypeStatus: local.prototypeStatus ?? remote.prototypeStatus ?? 'pending',
          prototypeUrl: local.prototypeUrl ?? remote.prototypeUrl ?? '',
          prototypeChecklist: local.prototypeChecklist ?? remote.prototypeChecklist ?? { ...DEFAULT_PROTOTYPE_CHECKLIST },
        }
      : {};

    const preserveLocalNextCallFields = !hasNextCallColumns
      ? {
          nextCallDate: local.nextCallDate ?? remote.nextCallDate ?? '',
          nextCallTime: local.nextCallTime ?? remote.nextCallTime ?? '',
          nextCallNote: local.nextCallNote ?? remote.nextCallNote ?? '',
        }
      : {};

    const preserveLocalFollowUpOwner = !hasFollowUpOwnerColumn
      ? {
          followUpOwner: local.followUpOwner ?? remote.followUpOwner ?? '',
        }
      : {};

    const preserveLocalProposalFields = !hasProposalColumns
      ? {
          proposalScopes: local.proposalScopes ?? remote.proposalScopes,
          proposalScopeNotes: local.proposalScopeNotes ?? remote.proposalScopeNotes ?? '',
          proposalMonthlyFee: local.proposalMonthlyFee ?? remote.proposalMonthlyFee ?? 0,
          contractStatus: local.contractStatus ?? remote.contractStatus ?? 'not_sent',
          contractUrl: local.contractUrl ?? remote.contractUrl ?? '',
          contractDocumentId: local.contractDocumentId ?? remote.contractDocumentId ?? '',
          contractAcceptedAt: local.contractAcceptedAt ?? remote.contractAcceptedAt ?? '',
          clientLegalName: local.clientLegalName ?? remote.clientLegalName ?? '',
          clientTaxId: local.clientTaxId ?? remote.clientTaxId ?? '',
          clientEmail: local.clientEmail ?? remote.clientEmail ?? '',
          clientAddress: local.clientAddress ?? remote.clientAddress ?? '',
        }
      : {};

    const preserveLocalCustomLinks = !hasCustomLinksColumn
      ? {
          customLinks: local.customLinks ?? remote.customLinks ?? [],
        }
      : {};

    if (localTs > remoteTs) {
      const mergedLogs = mergeServiceLogsById(remoteLogs, localLogs, deletedLogIds);
      return {
        ...local,
        notes: local.notes?.trim() ? local.notes : remote.notes || '',
        websiteOrSocial: local.websiteOrSocial?.trim()
          ? local.websiteOrSocial
          : remote.websiteOrSocial || '',
        serviceLogs: mergedLogs,
        callCount: Math.max(
          Number(local.callCount) || 0,
          Number(remote.callCount) || 0,
          mergedLogs.length
        ),
      };
    }

    if (!hasServiceLogsColumn || remoteWasCorrupted) {
      const mergedLogs = mergeServiceLogsById(localLogs, remoteLogs, deletedLogIds);
      return {
        ...remote,
        ...preserveLocalMeetingFields,
        ...preserveLocalNextCallFields,
        ...preserveLocalFollowUpOwner,
        ...preserveLocalProposalFields,
        ...preserveLocalCustomLinks,
        notes: remote.notes?.trim() ? remote.notes : local.notes || '',
        websiteOrSocial: remote.websiteOrSocial?.trim()
          ? remote.websiteOrSocial
          : local.websiteOrSocial || '',
        serviceLogs: mergedLogs,
        callCount: Math.max(
          Number(remote.callCount) || 0,
          Number(local.callCount) || 0,
          mergedLogs.length
        ),
      };
    }

    // Prioritize Google Sheets remoteLogs while safely keeping unpushed local logs (never wipe with empty)
    const mergedServiceLogs = mergeServiceLogsById(remoteLogs, localLogs, deletedLogIds);

    return {
      ...remote,
      ...preserveLocalMeetingFields,
      ...preserveLocalNextCallFields,
      ...preserveLocalFollowUpOwner,
      ...preserveLocalProposalFields,
      ...preserveLocalCustomLinks,
      notes: remote.notes?.trim() ? remote.notes : local.notes || '',
      websiteOrSocial: remote.websiteOrSocial?.trim()
        ? remote.websiteOrSocial
        : local.websiteOrSocial || '',
      serviceLogs: mergedServiceLogs,
      callCount: Math.max(
        Number(remote.callCount) || 0,
        mergedServiceLogs.length
      ),
    };
  });
}

export function mergeLeadBeforeSheetPush(
  localLead: Lead,
  remoteLead: Lead | undefined,
  deletedLogIds?: ReadonlySet<string>
): { mergedLead: Lead; gainedRemoteLogs: boolean } {
  const localLogs = Array.isArray(localLead.serviceLogs) ? localLead.serviceLogs : [];
  if (!remoteLead) {
    return {
      mergedLead: {
        ...localLead,
        serviceLogs: localLogs.filter((l) => !deletedLogIds?.has(l.id)),
      },
      gainedRemoteLogs: false,
    };
  }

  const remoteLogs = Array.isArray(remoteLead.serviceLogs) ? remoteLead.serviceLogs : [];
  const mergedLogs = mergeServiceLogsById(localLogs, remoteLogs, deletedLogIds);
  const localIds = new Set(localLogs.map((l) => l.id));
  const addedFromRemote = mergedLogs.filter((l) => !localIds.has(l.id)).length;

  const callCount =
    addedFromRemote > 0
      ? Math.max(Number(localLead.callCount) || 0, Number(remoteLead.callCount) || 0, mergedLogs.length)
      : Number(localLead.callCount) || 0;

  return {
    mergedLead: {
      ...localLead,
      serviceLogs: mergedLogs,
      callCount,
    },
    gainedRemoteLogs: addedFromRemote > 0,
  };
}

export function mergeLocalMutationWithLatest(
  queuedLead: Lead,
  currentStoreLead: Lead | undefined,
  deletedLogIds?: ReadonlySet<string>
): Lead {
  const queuedLogs = (Array.isArray(queuedLead.serviceLogs) ? queuedLead.serviceLogs : []).filter(
    (l) => !deletedLogIds?.has(l.id)
  );
  if (!currentStoreLead) {
    return { ...queuedLead, serviceLogs: queuedLogs };
  }

  const currentLogs = (
    Array.isArray(currentStoreLead.serviceLogs) ? currentStoreLead.serviceLogs : []
  ).filter((l) => !deletedLogIds?.has(l.id));

  const queuedTs = Date.parse(queuedLead.updatedAt || '') || 0;
  const currentTs = Date.parse(currentStoreLead.updatedAt || '') || 0;

  if (currentTs > queuedTs) {
    const mergedLogs = mergeServiceLogsById(currentLogs, queuedLogs, deletedLogIds);
    const currentIds = new Set(currentLogs.map((l) => l.id));
    const addedCount = mergedLogs.filter((l) => !currentIds.has(l.id)).length;
    return {
      ...currentStoreLead,
      serviceLogs: mergedLogs,
      callCount:
        addedCount > 0
          ? Math.max(Number(currentStoreLead.callCount) || 0, Number(queuedLead.callCount) || 0, mergedLogs.length)
          : Number(currentStoreLead.callCount) || 0,
    };
  }

  const mergedLogs = mergeServiceLogsById(queuedLogs, currentLogs, deletedLogIds);
  const queuedIds = new Set(queuedLogs.map((l) => l.id));
  const addedCount = mergedLogs.filter((l) => !queuedIds.has(l.id)).length;
  return {
    ...queuedLead,
    serviceLogs: mergedLogs,
    callCount:
      addedCount > 0
        ? Math.max(Number(queuedLead.callCount) || 0, Number(currentStoreLead.callCount) || 0, mergedLogs.length)
        : Number(queuedLead.callCount) || 0,
  };
}

export function formatCurrentTimestampBR(now: Date = new Date()): string {
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

export interface LeadInteractionStats {
  callCount: number;
  whatsappCount: number;
  personalCount: number;
  total: number;
}

export function computeLeadInteractionStats(
  lead: Pick<Lead, 'callCount' | 'serviceLogs'>
): LeadInteractionStats {
  const logs = Array.isArray(lead.serviceLogs) ? lead.serviceLogs : [];
  if (logs.length === 0) {
    const legacyCalls = Math.max(0, Number(lead.callCount) || 0);
    return {
      callCount: legacyCalls,
      whatsappCount: 0,
      personalCount: 0,
      total: legacyCalls,
    };
  }

  let callCount = 0;
  let whatsappCount = 0;
  let personalCount = 0;
  for (const log of logs) {
    if (log.contactType === 'WhatsApp') {
      whatsappCount += 1;
    } else if (log.contactType === 'Pessoal') {
      personalCount += 1;
    } else {
      callCount += 1;
    }
  }

  return {
    callCount,
    whatsappCount,
    personalCount,
    total: logs.length,
  };
}

export function shouldUnlockMeetingAndProposal(
  lead: Pick<
    Lead,
    | 'status'
    | 'nextFollowUp'
    | 'meetingTime'
    | 'meetingUrl'
    | 'prototypeUrl'
    | 'contractStatus'
    | 'contractUrl'
  >,
  manuallyUnlocked: boolean
): boolean {
  if (manuallyUnlocked) return true;
  if (
    lead.status === 'Agendados' ||
    lead.status === 'Proposta Enviada' ||
    lead.status === 'Fechado (Ganho)'
  ) {
    return true;
  }
  const hasActiveMeetingDate =
    Boolean(lead.nextFollowUp?.trim()) &&
    lead.status !== 'Para Prospectar' &&
    lead.status !== 'Perdido';
  if (
    hasActiveMeetingDate ||
    lead.meetingTime?.trim() ||
    lead.meetingUrl?.trim() ||
    lead.prototypeUrl?.trim() ||
    lead.contractUrl?.trim() ||
    (lead.contractStatus && lead.contractStatus !== 'not_sent')
  ) {
    return true;
  }
  return false;
}

export function buildQuickNoAnswerOutcome(
  lead: Lead,
  channel: 'Ligação' | 'WhatsApp' | 'Pessoal',
  author: string,
  referenceDate: Date = new Date()
): Lead {
  const nextDate = new Date(referenceDate);
  nextDate.setDate(nextDate.getDate() + 2);
  const nextCallDate = getTodayIsoDate(nextDate);
  const content =
    channel === 'Ligação'
      ? 'Tentativa de ligação — não atendeu'
      : channel === 'WhatsApp'
        ? 'Tentativa de contato via WhatsApp — aguardando resposta'
        : 'Tentativa de contato presencial — não encontrado';

  const newLog: ServiceLog = {
    id: generateUuid(),
    timestamp: formatCurrentTimestampBR(referenceDate),
    author: author || lead.owner || 'Cláudio',
    contactType: channel,
    targetStatus: lead.status,
    content,
  };

  return {
    ...lead,
    callCount: (Number(lead.callCount) || 0) + 1,
    nextCallDate,
    followUpOwner: lead.followUpOwner?.trim() || author || lead.owner || 'Cláudio',
    nextCallNote: lead.nextCallNote?.trim() || 'Retornar contato (+2 dias)',
    serviceLogs: [newLog, ...(Array.isArray(lead.serviceLogs) ? lead.serviceLogs : [])],
  };
}

export function buildQuickPositiveInterestOutcome(
  lead: Lead,
  channel: 'Ligação' | 'WhatsApp' | 'Pessoal',
  author: string,
  referenceDate: Date = new Date()
): Lead {
  const shouldPromote =
    lead.status === 'Para Prospectar' || lead.status === 'Interesse / Conversa';
  const nextStatus: LeadStatus = shouldPromote ? 'Agendados' : lead.status;
  const newLog: ServiceLog = {
    id: generateUuid(),
    timestamp: formatCurrentTimestampBR(referenceDate),
    author: author || lead.owner || 'Cláudio',
    contactType: channel,
    targetStatus: nextStatus,
    content: '✅ Interesse confirmado — avançado para agendamento de reunião e proposta.',
  };

  return {
    ...lead,
    status: nextStatus,
    callCount: (Number(lead.callCount) || 0) + 1,
    serviceLogs: [newLog, ...(Array.isArray(lead.serviceLogs) ? lead.serviceLogs : [])],
  };
}

export function buildQuickNotInterestedOutcome(
  lead: Lead,
  channel: 'Ligação' | 'WhatsApp' | 'Pessoal',
  author: string,
  reason: string,
  referenceDate: Date = new Date()
): Lead {
  const cleanReason = reason.trim() || 'Sem interesse no momento';
  const newLog: ServiceLog = {
    id: generateUuid(),
    timestamp: formatCurrentTimestampBR(referenceDate),
    author: author || lead.owner || 'Cláudio',
    contactType: channel,
    targetStatus: 'Perdido',
    content: `❌ Sem interesse (Motivo: ${cleanReason})`,
  };

  return {
    ...lead,
    status: 'Perdido',
    callCount: (Number(lead.callCount) || 0) + 1,
    nextFollowUp: '',
    meetingTime: '',
    nextCallDate: '',
    nextCallTime: '',
    nextCallNote: '',
    followUpOwner: '',
    serviceLogs: [newLog, ...(Array.isArray(lead.serviceLogs) ? lead.serviceLogs : [])],
  };
}



