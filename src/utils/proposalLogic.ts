import { ContractStatus, Lead } from '../types/crm';
import { buildWhatsAppUrl, formatCurrencyBRL } from './crmLogic';

export interface OfficialBoraPlan {
  id: 'essencial' | 'busca-local' | 'aceleracao-maxima';
  catalogId: string;
  optionLabel: string;
  shortName: string;
  title: string;
  fullTitle: string;
  subtitle: string;
  badge: string;
  setupValue: number;
  monthlyFee: number;
  deliverables: string[];
}

export const OFFICIAL_BORA_PLANS: readonly OfficialBoraPlan[] = [
  {
    id: 'essencial',
    catalogId: 'combo-1-essencial',
    optionLabel: 'OPÇÃO 1',
    shortName: 'Presença Essencial',
    title: 'Site Institucional de Alta Conversão',
    fullTitle: 'PRESENÇA ESSENCIAL — Site Institucional de Alta Conversão',
    subtitle: 'Ideal para estabelecer autoridade e canal direto via WhatsApp.',
    badge: 'Essencial',
    setupValue: 1799,
    monthlyFee: 247,
    deliverables: [
      'Hospedagem de Alta Performance: Servidor seguro e otimizado para navegação rápida',
      'Indexação Avançada: Inclusão no Google Search, Bing e Inteligências Artificiais',
      'Manutenção Mensal: Inclui 1 alteração de conteúdo por mês',
    ],
  },
  {
    id: 'busca-local',
    catalogId: 'combo-2-busca-local',
    optionLabel: 'OPÇÃO 2',
    shortName: 'Presença + Busca Local',
    title: 'Site + Google Meu Negócio (GMN)',
    fullTitle: 'PRESENÇA + BUSCA LOCAL — Site + Google Meu Negócio (GMN)',
    subtitle: 'Focado em dominar as buscas locais da sua região e atrair clientes diariamente.',
    badge: 'Mais Escolhido',
    setupValue: 1999,
    monthlyFee: 697,
    deliverables: [
      'Tudo da Opção 1: Hospedagem completa e indexação no Google, Bing e IAs',
      'Manutenção Ampliada: 2 alterações de conteúdo por mês no site',
      'Otimização Completa do Perfil GMN: Configuração estratégica para topo de buscas locais',
      'Gestão de Reputação & Conteúdo: Respostas profissionais a avaliações, 1 postagem semanal + fotos/vídeos',
    ],
  },
  {
    id: 'aceleracao-maxima',
    catalogId: 'combo-3-aceleracao-maxima',
    optionLabel: 'OPÇÃO 3',
    shortName: 'Aceleração Máxima',
    title: 'Site + GMN + Google Ads (Anúncios)',
    fullTitle: 'ACELERAÇÃO MÁXIMA — Site + GMN + Google Ads (Anúncios)',
    subtitle: 'Estratégia completa para colocar sua empresa no topo imediato do Google.',
    badge: 'Escala Máxima',
    setupValue: 2499,
    monthlyFee: 997,
    deliverables: [
      'Tudo da Opção 2 com Suporte Ilimitado: Hospedagem, indexação avançada e alterações de site ilimitadas',
      'Gestão Intensa de GMN: Otimização completa, resposta de avaliações, 2 postagens por semana + fotos/vídeos',
      'Gestão de Anúncios Patrocinados (Google Ads): Criação e otimização de campanhas para primeiras posições',
    ],
  },
] as const;

export function findMatchingOfficialPlan(
  setupValue: number,
  monthlyFee: number
): OfficialBoraPlan | null {
  const setup = Math.round((Number(setupValue) || 0) * 100);
  const monthly = Math.round((Number(monthlyFee) || 0) * 100);
  return (
    OFFICIAL_BORA_PLANS.find(
      (plan) =>
        Math.round(plan.setupValue * 100) === setup &&
        Math.round(plan.monthlyFee * 100) === monthly
    ) ?? null
  );
}

export const PROPOSAL_SCOPE_OPTIONS = [
  'Criação de Site Institucional / Landing Page de Alta Conversão',
  'Hospedagem de Alta Performance e Indexação no Google, Bing e IAs',
  'Otimização Completa do Google Meu Negócio (GMN) + Gestão Semanal',
  'Gestão de Anúncios Patrocinados (Google Ads)',
] as const;

export const DEFAULT_PROPOSAL_SCOPES: string[] = [
  PROPOSAL_SCOPE_OPTIONS[0],
  PROPOSAL_SCOPE_OPTIONS[1],
];

export const CONTRACT_STATUS_META: Record<
  ContractStatus,
  { label: string; badgeClass: string }
> = {
  not_sent: {
    label: 'Não enviado',
    badgeClass: 'border-slate-300 bg-slate-100 text-slate-700 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-300',
  },
  awaiting_acceptance: {
    label: 'Aguardando Aceite',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200',
  },
  contract_generated: {
    label: 'Contrato Gerado / Aguardando Assinatura',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-500/15 dark:text-sky-200',
  },
  signed: {
    label: '✅ Contrato Assinado',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200',
  },
};

export const VALID_CONTRACT_STATUSES = new Set<string>([
  'not_sent',
  'awaiting_acceptance',
  'contract_generated',
  'signed',
]);

export function normalizeContractStatus(raw: unknown): ContractStatus {
  const val = String(raw ?? '').trim();
  return VALID_CONTRACT_STATUSES.has(val) ? (val as ContractStatus) : 'not_sent';
}

export function normalizeProposalScopes(raw: unknown): string[] {
  if (raw === undefined || raw === null) {
    return [...DEFAULT_PROPOSAL_SCOPES];
  }
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) {
      return [...DEFAULT_PROPOSAL_SCOPES];
    }
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      return trimmed
        .split(/[\n;|]+/)
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return [...DEFAULT_PROPOSAL_SCOPES];
}

export function calculateSetupInstallments(setupValue: number): {
  total: number;
  entry50: number;
  delivery50: number;
} {
  const safeTotal = Math.max(0, Number(setupValue) || 0);
  const entry50 = Math.round(safeTotal * 50) / 100;
  const delivery50 = Math.round((safeTotal - entry50) * 100) / 100;
  return { total: safeTotal, entry50, delivery50 };
}

export function buildPublicProposalUrl(leadId: string, origin?: string): string {
  const resolvedOrigin =
    origin ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://crm-bora-km5j.vercel.app');
  return `${resolvedOrigin}/?proposta=${encodeURIComponent(leadId)}`;
}

export function buildPublicProposalApprovalUrl(leadId: string, origin?: string): string {
  return `${buildPublicProposalUrl(leadId, origin)}&acao=aprovar`;
}

export function resolvePublicProposalIdFromLocation(
  search: string,
  pathname: string
): string | null {
  const params = new URLSearchParams(search || '');
  const queryId = (params.get('proposta') || '').trim();
  if (queryId) return queryId;

  const pathMatch = (pathname || '').match(/^\/proposta\/([^/?#]+)/i);
  if (pathMatch && pathMatch[1]) {
    try {
      return decodeURIComponent(pathMatch[1]).trim() || null;
    } catch {
      return pathMatch[1].trim() || null;
    }
  }
  return null;
}

export function resolvePublicProposalAutoApproveFromLocation(search: string): boolean {
  const params = new URLSearchParams(search || '');
  return (params.get('acao') || '').trim().toLowerCase() === 'aprovar';
}

export function buildProposalWhatsAppShareUrl(
  lead: Pick<Lead, 'id' | 'companyName' | 'contactName' | 'phone' | 'estimatedValue' | 'proposalMonthlyFee'>,
  proposalUrl: string
): string | null {
  const baseUrl = buildWhatsAppUrl(lead.phone || '');
  if (!baseUrl) return null;

  const contact = lead.contactName?.trim() || 'tudo bem';
  const setup = Math.max(0, Number(lead.estimatedValue) || 0);
  const monthly = Math.max(0, Number(lead.proposalMonthlyFee) || 0);
  const lines = [
    `Olá, ${contact}! Tudo bem?`,
    `Preparamos a proposta comercial personalizada para *${lead.companyName}* pela Agência Bora Digital Strategy.`,
    '',
    ...(setup > 0
      ? [
          `Investimento Setup: ${formatCurrencyBRL(setup)} (50% entrada + 50% na entrega)`,
        ]
      : []),
    ...(monthly > 0 ? [`Manutenção Mensal: ${formatCurrencyBRL(monthly)}/mês`] : []),
    '',
    `Você pode revisar o escopo completo, visualizar os detalhes e aceitar online para gerar seu contrato aqui:`,
    proposalUrl,
    '',
    'Qualquer dúvida fico à disposição!',
  ];

  return `${baseUrl}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function formatCpfCnpjMask(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '').slice(0, 14);
  if (digits.length <= 11) {
    // CPF: 000.000.000-00
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
  }
  // CNPJ: 00.000.000/0000-00
  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
}

export interface FiscalQualificationInput {
  clientLegalName: string;
  clientTaxId: string;
  clientEmail: string;
  clientAddress: string;
}

export function validateFiscalQualification(
  input: FiscalQualificationInput
): { valid: true } | { valid: false; errors: Partial<Record<keyof FiscalQualificationInput, string>> } {
  const errors: Partial<Record<keyof FiscalQualificationInput, string>> = {};

  if (!input.clientLegalName || input.clientLegalName.trim().length < 3) {
    errors.clientLegalName = 'Informe a Razão Social ou Nome Completo (mínimo 3 caracteres).';
  }

  const taxDigits = (input.clientTaxId || '').replace(/\D/g, '');
  if (taxDigits.length !== 11 && taxDigits.length !== 14) {
    errors.clientTaxId = 'Informe um CPF válido (11 dígitos) ou CNPJ válido (14 dígitos).';
  }

  const email = (input.clientEmail || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.clientEmail = 'Informe um e-mail válido para envio do contrato.';
  }

  if (!input.clientAddress || input.clientAddress.trim().length < 10) {
    errors.clientAddress = 'Informe o endereço completo com rua, número, bairro, cidade/UF e CEP.';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return { valid: true };
}
