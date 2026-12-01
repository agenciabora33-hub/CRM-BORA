import { ContractStatus, Lead } from '../types/crm';
import { buildWhatsAppUrl, formatCurrencyBRL } from './crmLogic';

export const PROPOSAL_SCOPE_OPTIONS = [
  'Criação de Site Institucional / Landing Page de Alta Conversão',
  'Otimização e Posicionamento Google Business Profile (GBP)',
  'SEO Local & Copywriting Estratégico',
  'Gestão e Manutenção Mensal Contínua',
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
    badgeClass: 'border-zinc-700 bg-zinc-800/80 text-zinc-300',
  },
  awaiting_acceptance: {
    label: 'Aguardando Aceite',
    badgeClass: 'border-amber-500/40 bg-amber-500/15 text-amber-200',
  },
  contract_generated: {
    label: 'Contrato Gerado / Aguardando Assinatura',
    badgeClass: 'border-sky-500/40 bg-sky-500/15 text-sky-200',
  },
  signed: {
    label: '✅ Contrato Assinado',
    badgeClass: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200',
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
