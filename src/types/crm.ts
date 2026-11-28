export const LEAD_STATUSES = [
  'Para Prospectar',
  'Interesse / Conversa',
  'Agendados',
  'Reunião / Proposta',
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
}

export interface AgencySettings {
  companyName: string;
  logoUrl: string;
  teamMembers: [string, string];
  activeUser: string;
  appsScriptUrl: string;
  lastSyncedAt: string | null;
}

export type AppView = 'kanban' | 'agenda' | 'dashboard' | 'table';

export type FollowUpUrgency = 'overdue' | 'today' | 'upcoming' | 'future' | 'none';

export interface ToastMessage {
  id: string;
  message: string;
  variant: 'success' | 'info' | 'error';
}
