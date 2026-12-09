export const LEAD_STATUSES = [
  'Para Prospectar',
  'Interesse / Conversa',
  'Agendados',
  'Proposta Enviada',
  'Fechado (Ganho)',
  'Perdido',
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export type MeetingFormat = 'Online / Meet' | 'Presencial' | 'WhatsApp Vídeo';

export type PrototypeStatus = 'pending' | 'in_progress' | 'ready';

export interface PrototypeChecklist {
  auditedSiteGbp: boolean;
  adaptedToNiche: boolean;
  testedMobile: boolean;
}

export interface ServiceLog {
  id: string;
  timestamp: string;
  author: string;
  content: string;
  contactType?: 'Ligação' | 'WhatsApp' | 'Pessoal';
  targetStatus?: LeadStatus;
  scheduledBadge?: string;
}

export type ContractStatus =
  | 'not_sent'
  | 'awaiting_acceptance'
  | 'contract_generated'
  | 'signed';

export interface CustomLeadLink {
  id: string;
  label: string;
  url: string;
}

export interface Lead {
  id: string;
  createdAt: string;
  updatedAt: string;
  owner: string;
  companyName: string;
  contactName: string;
  phone: string;
  websiteOrSocial: string;
  websiteUrl: string;
  googleBusinessUrl: string;
  instagramUrl: string;
  facebookUrl: string;
  otherSocialUrl: string;
  customLinks?: CustomLeadLink[];
  niche: string;
  status: LeadStatus;
  callCount: number;
  estimatedValue: number;
  nextFollowUp: string;
  notes: string;
  serviceLogs?: ServiceLog[];
  meetingTime?: string;
  meetingFormat?: MeetingFormat;
  meetingUrl?: string;
  prototypeStatus?: PrototypeStatus;
  prototypeUrl?: string;
  prototypeChecklist?: PrototypeChecklist;
  nextCallDate?: string;
  nextCallTime?: string;
  nextCallNote?: string;
  followUpOwner?: string;
  proposalScopes?: string[];
  proposalScopeNotes?: string;
  proposalMonthlyFee?: number;
  contractStatus?: ContractStatus;
  contractUrl?: string;
  contractDocumentId?: string;
  contractAcceptedAt?: string;
  clientLegalName?: string;
  clientTaxId?: string;
  clientEmail?: string;
  clientAddress?: string;
}

export interface AgencySettings {
  companyName: string;
  logoUrl: string;
  teamMembers: [string, string];
  activeUser: string;
  appsScriptUrl: string;
  lastSyncedAt: string | null;
}

export type AppView = 'kanban' | 'agenda' | 'dashboard' | 'table' | 'quotes';

export type FollowUpUrgency = 'overdue' | 'today' | 'upcoming' | 'future' | 'none';

export interface ToastMessage {
  id: string;
  message: string;
  variant: 'success' | 'info' | 'error';
}

export type QuoteStatus = 'Rascunho' | 'Enviado' | 'Aprovado' | 'Recusado';

export type QuoteBillingType = 'setup' | 'monthly' | 'bonus';

export type QuoteDiscountType = 'fixed' | 'percent';

export interface QuoteDiscount {
  type: QuoteDiscountType;
  value: number;
}

export interface QuoteItem {
  id: string;
  badge: string;
  title: string;
  deliverables: string;
  billingType: QuoteBillingType;
  quantity: number;
  unitPrice: number;
}

export interface QuoteProposal {
  id: string;
  code: string;
  status: QuoteStatus;
  createdAt: string;
  updatedAt: string;
  issueDate: string;
  validityPreset: '7' | '15' | '30' | 'custom';
  validityText: string;
  title: string;
  subtitle: string;
  leadId: string | null;
  clientCompany: string;
  clientContact: string;
  clientPhone: string;
  clientLocation: string;
  clientSegment: string;
  diagnosticObjective: string;
  items: QuoteItem[];
  setupDiscount: QuoteDiscount;
  monthlyDiscount: QuoteDiscount;
  paymentSetupTerms: string;
  paymentMonthlyTerms: string;
  deliveryDeadline: string;
  adBudgetNote: string;
  generalNotes: string;
  author: string;
}

