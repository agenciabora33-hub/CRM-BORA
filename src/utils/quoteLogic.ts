import {
  Lead,
  QuoteBillingType,
  QuoteDiscount,
  QuoteItem,
  QuoteProposal,
  QuoteStatus,
  ServiceLog,
} from '../types/crm';
import {
  formatCurrencyBRL,
  formatDateBR,
  generateUuid,
  getTodayIsoDate,
  normalizeDiagnosticDisplay,
} from './crmLogic';

export interface BoraPartnerContact {
  id: 'claudio' | 'elizandra';
  displayName: string;
  phoneDisplay: string;
  whatsappDigits: string;
}

export const BORA_PARTNERS: Record<'claudio' | 'elizandra', BoraPartnerContact> = {
  claudio: {
    id: 'claudio',
    displayName: 'Cláudio',
    phoneDisplay: '(54) 98116-4282',
    whatsappDigits: '5554981164282',
  },
  elizandra: {
    id: 'elizandra',
    displayName: 'Elizandra',
    phoneDisplay: '(54) 99183-9276',
    whatsappDigits: '5554991839276',
  },
};

export function resolvePartnerContact(author?: string): BoraPartnerContact {
  const normalized = (author || '').trim().toLowerCase();
  if (normalized.includes('elis') || normalized.includes('elizandra')) {
    return BORA_PARTNERS.elizandra;
  }
  return BORA_PARTNERS.claudio;
}

export const BORA_BRAND_INFO = {
  name: 'Bora Digital Strategy',
  tagline: 'Presença Digital, SEO Local & Tráfego Pago',
  cityState: 'Caxias do Sul • RS',
  claudioPhone: BORA_PARTNERS.claudio.phoneDisplay,
  elizandraPhone: BORA_PARTNERS.elizandra.phoneDisplay,
  email: 'contato@boradigital.com.br',
  website: 'boradigital.com.br',
  certifications: [
    'Google Marketing & IA',
    'IBM Growth Hacking & GenAI',
    'UC Davis SEO',
    'University of Illinois Digital Marketing',
  ],
} as const;

export const QUOTE_STATUSES: readonly QuoteStatus[] = [
  'Rascunho',
  'Enviado',
  'Aprovado',
  'Recusado',
];

export interface BoraCatalogEntry {
  id: string;
  category: 'combo' | 'avulso' | 'recorrente';
  name: string;
  summaryPrice: string;
  items: Omit<QuoteItem, 'id'>[];
}

export const BORA_SERVICE_CATALOG: readonly BoraCatalogEntry[] = [
  {
    id: 'combo-1-essencial',
    category: 'combo',
    name: 'Opção 1 • Presença Essencial',
    summaryPrice: 'Setup R$ 1.799 + R$ 247/mês',
    items: [
      {
        badge: 'Pacote Essencial',
        title: 'Site Profissional de Alta Conversão + Estrutura Base',
        deliverables: [
          'Design exclusivo focado em conversão no WhatsApp e telefone',
          'Otimização mobile-first e carregamento ultrarrápido',
          'Configuração técnica inicial de SEO e rastreamento (GA4/Tag)',
        ].join('\n'),
        billingType: 'setup',
        quantity: 1,
        unitPrice: 1799,
      },
      {
        badge: 'Recorrência',
        title: 'Hospedagem de Alta Performance + Manutenção Contínua',
        deliverables: [
          'Servidor cloud de alta velocidade, SSL e backups automáticos',
          'Atualizações de segurança, monitoramento de uptime e suporte mensal',
        ].join('\n'),
        billingType: 'monthly',
        quantity: 1,
        unitPrice: 247,
      },
    ],
  },
  {
    id: 'combo-2-busca-local',
    category: 'combo',
    name: 'Opção 2 • Presença + Busca Local',
    summaryPrice: 'Setup R$ 1.999 + R$ 697/mês',
    items: [
      {
        badge: 'Mais Escolhido',
        title: 'Site Alta Conversão + Otimização Google Meu Negócio (Setup)',
        deliverables: [
          'Site profissional com copywriting estratégico e botões diretos de WhatsApp',
          'Reestruturação completa do Perfil da Empresa no Google (GBP/Maps)',
          'Otimização técnica SEO Local & SXO para buscas regionais',
        ].join('\n'),
        billingType: 'setup',
        quantity: 1,
        unitPrice: 1999,
      },
      {
        badge: 'Recorrência Local',
        title: 'Gestão Mensal Google Meu Negócio + Hospedagem & Suporte',
        deliverables: [
          'Postagens semanais, atualização de fotos, serviços e palavras-chave no Maps',
          'Gestão de avaliações e relatório mensal de ligações e rotas geradas',
          'Hospedagem cloud de alta performance e manutenção inclusas',
        ].join('\n'),
        billingType: 'monthly',
        quantity: 1,
        unitPrice: 697,
      },
    ],
  },
  {
    id: 'combo-3-aceleracao-maxima',
    category: 'combo',
    name: 'Opção 3 • Aceleração Máxima',
    summaryPrice: 'Setup R$ 2.499 + R$ 997/mês',
    items: [
      {
        badge: 'Escala Completa',
        title: 'Ecossistema Digital Completo (Site + SEO/GEO + Setup Google Ads)',
        deliverables: [
          'Site institucional + Landing Page dedicada para campanhas de Google Ads',
          'Estruturação técnica SEO, SXO & GEO (otimização para buscas com IA)',
          'Setup completo de Google Ads, Pixel, GA4 e rastreamento de conversões',
        ].join('\n'),
        billingType: 'setup',
        quantity: 1,
        unitPrice: 2499,
      },
      {
        badge: 'Growth Mensal',
        title: 'Gestão Mensal Google Ads + GBP + Hospedagem Performance',
        deliverables: [
          'Otimização contínua de campanhas de pesquisa local no Google Ads',
          'Gestão ativa do Google Meu Negócio e melhoria contínua de conversão',
          'Hospedagem dedicada, manutenção técnica e reunião mensal de resultados',
        ].join('\n'),
        billingType: 'monthly',
        quantity: 1,
        unitPrice: 997,
      },
    ],
  },
  {
    id: 'avulso-site-profissional',
    category: 'avulso',
    name: 'Site Profissional de Alta Conversão',
    summaryPrice: 'Setup R$ 1.799',
    items: [
      {
        badge: 'Projeto Web',
        title: 'Site Profissional de Alta Conversão',
        deliverables: [
          'Layout sob medida orientado à geração de contatos comerciais',
          'Integração direta com WhatsApp, formulários e Google Maps',
          'Velocidade otimizada para Core Web Vitals e dispositivos móveis',
        ].join('\n'),
        billingType: 'setup',
        quantity: 1,
        unitPrice: 1799,
      },
    ],
  },
  {
    id: 'avulso-landing-page',
    category: 'avulso',
    name: 'Landing Page Focada em Conversão / Ads',
    summaryPrice: 'Setup R$ 1.297',
    items: [
      {
        badge: 'Conversão / Ads',
        title: 'Landing Page Focada em Conversão / Ads',
        deliverables: [
          'Página de oferta única com copy persuasiva e prova social',
          'Rastreamento avançado de cliques no WhatsApp e envio de leads',
          'Estrutura leve ideal para campanhas de Google Ads e Meta Ads',
        ].join('\n'),
        billingType: 'setup',
        quantity: 1,
        unitPrice: 1297,
      },
    ],
  },
  {
    id: 'avulso-gbp',
    category: 'avulso',
    name: 'Cadastro e Otimização Google Meu Negócio (GBP)',
    summaryPrice: 'Setup R$ 897',
    items: [
      {
        badge: 'Google Maps',
        title: 'Cadastro e Otimização Google Meu Negócio (GBP)',
        deliverables: [
          'Auditoria completa de categorias, área de atendimento e descrição SEO',
          'Padronização de catálogo de serviços, produtos e perguntas frequentes',
          'Padronização de fotos geolocalizadas e orientações para captação de reviews',
        ].join('\n'),
        billingType: 'setup',
        quantity: 1,
        unitPrice: 897,
      },
    ],
  },
  {
    id: 'avulso-seo-sxo-geo',
    category: 'avulso',
    name: 'Otimização Técnica SEO, SXO & GEO para IAs',
    summaryPrice: 'Setup R$ 1.197',
    items: [
      {
        badge: 'SEO & IA',
        title: 'Otimização Técnica SEO, SXO & GEO para IAs',
        deliverables: [
          'Implementação de Schema.org (LocalBusiness, FAQ, Services)',
          'Arquitetura semântica otimizada para Google Search e respostas de IAs',
          'Otimização de títulos, meta descriptions, headings e indexação técnica',
        ].join('\n'),
        billingType: 'setup',
        quantity: 1,
        unitPrice: 1197,
      },
    ],
  },
  {
    id: 'recorrente-gbp',
    category: 'recorrente',
    name: 'Gestão Mensal de Google Meu Negócio',
    summaryPrice: 'R$ 497/mês',
    items: [
      {
        badge: 'Recorrência',
        title: 'Gestão Mensal de Google Meu Negócio',
        deliverables: [
          'Publicações semanais de novidades, ofertas e serviços no perfil',
          'Respostas estratégicas a avaliações e monitoramento da concorrência local',
          'Relatório mensal com evolução de visualizações, cliques e chamadas',
        ].join('\n'),
        billingType: 'monthly',
        quantity: 1,
        unitPrice: 497,
      },
    ],
  },
  {
    id: 'recorrente-google-ads',
    category: 'recorrente',
    name: 'Gestão Mensal de Tráfego Google Ads',
    summaryPrice: 'R$ 697/mês',
    items: [
      {
        badge: 'Tráfego Pago',
        title: 'Gestão Mensal de Tráfego Google Ads',
        deliverables: [
          'Gestão de campanhas de Rede de Pesquisa para intenção imediata de compra',
          'Negativação contínua de termos e otimização de custo por lead (CPL)',
          'Relatório mensal transparente de cliques, leads e retorno estimado',
        ].join('\n'),
        billingType: 'monthly',
        quantity: 1,
        unitPrice: 697,
      },
    ],
  },
  {
    id: 'recorrente-hospedagem',
    category: 'recorrente',
    name: 'Hospedagem de Alta Performance + Manutenção',
    summaryPrice: 'R$ 247/mês',
    items: [
      {
        badge: 'Infraestrutura',
        title: 'Hospedagem de Alta Performance + Manutenção',
        deliverables: [
          'Hospedagem cloud otimizada com certificado SSL e cache avançado',
          'Backups periódicos, atualizações técnicas e suporte para pequenos ajustes',
        ].join('\n'),
        billingType: 'monthly',
        quantity: 1,
        unitPrice: 247,
      },
    ],
  },
];

export function createBlankQuoteItem(billingType: QuoteBillingType = 'setup'): QuoteItem {
  return {
    id: generateUuid(),
    badge: billingType === 'bonus' ? 'Cortesia' : billingType === 'monthly' ? 'Recorrência' : 'Projeto',
    title: '',
    deliverables: '',
    billingType,
    quantity: 1,
    unitPrice: 0,
  };
}

export function instantiateCatalogItems(catalogId: string): QuoteItem[] {
  const entry = BORA_SERVICE_CATALOG.find((c) => c.id === catalogId);
  if (!entry) return [];
  return entry.items.map((item) => ({
    ...item,
    id: generateUuid(),
  }));
}

export function generateQuoteCode(
  existingQuotes: Pick<QuoteProposal, 'code'>[],
  referenceDate: Date = new Date()
): string {
  const year = referenceDate.getFullYear();
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const day = String(referenceDate.getDate()).padStart(2, '0');
  const prefix = `BDS-${year}${month}${day}-`;

  let maxSeq = 0;
  for (const quote of existingQuotes) {
    if (quote.code && quote.code.startsWith(prefix)) {
      const suffix = quote.code.slice(prefix.length);
      const parsed = Number.parseInt(suffix, 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }

  const nextSeq = String(maxSeq + 1).padStart(2, '0');
  return `${prefix}${nextSeq}`;
}

export function formatValidityLabel(
  issueDateIso: string,
  preset: QuoteProposal['validityPreset'],
  customText: string
): string {
  if (preset === 'custom') {
    return customText.trim() || '15 dias corridos';
  }
  const days = Number.parseInt(preset, 10) || 15;
  const baseMatch = issueDateIso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!baseMatch) {
    return `${days} dias corridos`;
  }
  const dt = new Date(Number(baseMatch[1]), Number(baseMatch[2]) - 1, Number(baseMatch[3]));
  dt.setDate(dt.getDate() + days);
  const validUntil = formatDateBR(getTodayIsoDate(dt));
  return `${days} dias (até ${validUntil})`;
}

export interface QuoteTotalsResult {
  setupItems: QuoteItem[];
  monthlyItems: QuoteItem[];
  bonusItems: QuoteItem[];
  setupSubtotal: number;
  setupDiscountAmount: number;
  setupTotal: number;
  monthlySubtotal: number;
  monthlyDiscountAmount: number;
  monthlyTotal: number;
  opportunityValue: number;
}

function computeDiscountAmount(subtotal: number, discount?: QuoteDiscount): number {
  if (!discount || subtotal <= 0) return 0;
  const rawVal = Math.max(0, Number(discount.value) || 0);
  if (rawVal === 0) return 0;
  const amount =
    discount.type === 'percent' ? (subtotal * Math.min(100, rawVal)) / 100 : rawVal;
  return Math.min(subtotal, Math.round(amount * 100) / 100);
}

export function calculateQuoteTotals(
  items: QuoteItem[],
  setupDiscount?: QuoteDiscount,
  monthlyDiscount?: QuoteDiscount
): QuoteTotalsResult {
  const setupItems: QuoteItem[] = [];
  const monthlyItems: QuoteItem[] = [];
  const bonusItems: QuoteItem[] = [];

  for (const item of items) {
    if (item.billingType === 'monthly') monthlyItems.push(item);
    else if (item.billingType === 'bonus') bonusItems.push(item);
    else setupItems.push(item);
  }

  const lineSum = (list: QuoteItem[]) =>
    list.reduce(
      (sum, item) =>
        sum + Math.max(0, Number(item.quantity) || 0) * Math.max(0, Number(item.unitPrice) || 0),
      0
    );

  const setupSubtotal = Math.round(lineSum(setupItems) * 100) / 100;
  const monthlySubtotal = Math.round(lineSum(monthlyItems) * 100) / 100;

  const setupDiscountAmount = computeDiscountAmount(setupSubtotal, setupDiscount);
  const monthlyDiscountAmount = computeDiscountAmount(monthlySubtotal, monthlyDiscount);

  const setupTotal = Math.max(0, Math.round((setupSubtotal - setupDiscountAmount) * 100) / 100);
  const monthlyTotal = Math.max(
    0,
    Math.round((monthlySubtotal - monthlyDiscountAmount) * 100) / 100
  );

  const opportunityValue =
    setupTotal > 0 || monthlyTotal > 0 ? Math.round((setupTotal + monthlyTotal) * 100) / 100 : 0;

  return {
    setupItems,
    monthlyItems,
    bonusItems,
    setupSubtotal,
    setupDiscountAmount,
    setupTotal,
    monthlySubtotal,
    monthlyDiscountAmount,
    monthlyTotal,
    opportunityValue,
  };
}

function buildLeadDiagnosticObjective(lead: Lead): string {
  const parts: string[] = [];
  const diag = normalizeDiagnosticDisplay(lead.websiteOrSocial || '');
  if (diag) {
    parts.push(`Diagnóstico inicial: ${diag}.`);
  }
  if (lead.notes?.trim()) {
    parts.push(lead.notes.trim());
  }
  if (parts.length === 0) {
    return `Estruturar a presença digital da ${lead.companyName} para gerar mais visibilidade no Google, autoridade regional e conversão direta de clientes pelo WhatsApp.`;
  }
  return parts.join('\n');
}

export function createBlankQuote(
  existingQuotes: Pick<QuoteProposal, 'code'>[],
  author: string,
  referenceDate: Date = new Date()
): QuoteProposal {
  const todayIso = getTodayIsoDate(referenceDate);
  const nowIso = referenceDate.toISOString();
  return {
    id: generateUuid(),
    code: generateQuoteCode(existingQuotes, referenceDate),
    status: 'Rascunho',
    createdAt: nowIso,
    updatedAt: nowIso,
    issueDate: todayIso,
    validityPreset: '15',
    validityText: formatValidityLabel(todayIso, '15', ''),
    title: 'Proposta Comercial & Estratégia Digital',
    subtitle: 'Estrutura de alta conversão para dominar o Google, Maps e WhatsApp',
    leadId: null,
    clientCompany: '',
    clientContact: '',
    clientPhone: '',
    clientLocation: 'Caxias do Sul / Serra Gaúcha',
    clientSegment: '',
    diagnosticObjective:
      'Desenvolver uma estrutura digital orientada à conversão comercial, posicionando a empresa nas primeiras buscas locais do Google e transformando visitas em atendimentos qualificados no WhatsApp.',
    items: instantiateCatalogItems('combo-2-busca-local'),
    setupDiscount: { type: 'fixed', value: 0 },
    monthlyDiscount: { type: 'fixed', value: 0 },
    paymentSetupTerms: '50% na aprovação da proposta + 50% na entrega publicada',
    paymentMonthlyTerms: 'Faturamento mensal via PIX ou Boleto (após ativação)',
    deliveryDeadline: '7 a 12 dias úteis após o envio do briefing e materiais',
    adBudgetNote:
      'Observação de mídia: caso inclua gestão de Google Ads, o investimento em cliques é pago diretamente pelo cliente na conta do Google Ads (valor recomendado à parte).',
    generalNotes: '',
    author: author || 'Cláudio',
  };
}

export function createDraftQuoteFromLead(
  lead: Lead,
  existingQuotes: Pick<QuoteProposal, 'code'>[],
  author: string,
  referenceDate: Date = new Date()
): QuoteProposal {
  const base = createBlankQuote(existingQuotes, author, referenceDate);
  return {
    ...base,
    leadId: lead.id,
    clientCompany: lead.companyName || '',
    clientContact: lead.contactName || '',
    clientPhone: lead.phone || '',
    clientLocation: 'Caxias do Sul / Região',
    clientSegment: lead.niche || '',
    diagnosticObjective: buildLeadDiagnosticObjective(lead),
  };
}

export function buildQuoteFilename(clientCompany: string): string {
  const cleaned = (clientCompany || 'Cliente')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  const safeName = cleaned || 'Cliente';
  return `Proposta-Bora-Digital-${safeName}.pdf`;
}

export function buildQuoteWhatsAppUrl(
  quote: QuoteProposal,
  totals: QuoteTotalsResult
): string | null {
  const digits = (quote.clientPhone || '').replace(/\D/g, '');
  if (digits.length < 8) return null;
  const normalized = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;

  const contactName = quote.clientContact.trim() || quote.clientCompany.trim() || 'tudo bem';
  const companyLabel = quote.clientCompany.trim() || 'sua empresa';
  const validity =
    quote.validityPreset === 'custom'
      ? quote.validityText
      : formatValidityLabel(quote.issueDate, quote.validityPreset, quote.validityText);

  const lines: string[] = [
    `Olá, ${contactName}! Tudo bem?`,
    `Segue o resumo da proposta comercial *${quote.code}* preparada pela *Bora Digital Strategy* para a *${companyLabel}*:`,
    '',
  ];

  if (totals.setupItems.length > 0) {
    lines.push('*Investimento Único (Implementação / Setup):*');
    for (const item of totals.setupItems) {
      const lineVal = (Number(item.quantity) || 1) * (Number(item.unitPrice) || 0);
      lines.push(`• ${item.title || 'Serviço'} — ${formatCurrencyBRL(lineVal)}`);
    }
    if (totals.setupDiscountAmount > 0) {
      lines.push(`  Desconto aplicado: -${formatCurrencyBRL(totals.setupDiscountAmount)}`);
    }
    lines.push(`*Total Setup:* ${formatCurrencyBRL(totals.setupTotal)}`);
    lines.push('');
  }

  if (totals.monthlyItems.length > 0) {
    lines.push('*Recorrência Mensal (Acompanhamento / Infra):*');
    for (const item of totals.monthlyItems) {
      const lineVal = (Number(item.quantity) || 1) * (Number(item.unitPrice) || 0);
      lines.push(`• ${item.title || 'Mensalidade'} — ${formatCurrencyBRL(lineVal)}/mês`);
    }
    if (totals.monthlyDiscountAmount > 0) {
      lines.push(`  Desconto mensal: -${formatCurrencyBRL(totals.monthlyDiscountAmount)}`);
    }
    lines.push(`*Total Mensal:* ${formatCurrencyBRL(totals.monthlyTotal)}/mês`);
    lines.push('');
  }

  if (totals.bonusItems.length > 0) {
    lines.push('*Bônus / Cortesias incluídas:*');
    for (const item of totals.bonusItems) {
      lines.push(`• ${item.title || 'Bônus exclusivo'}`);
    }
    lines.push('');
  }

  const partner = resolvePartnerContact(quote.author);

  lines.push(`*Prazo estimado:* ${quote.deliveryDeadline}`);
  lines.push(`*Condição Setup:* ${quote.paymentSetupTerms}`);
  lines.push(`*Validade da proposta:* ${validity}`);
  lines.push('');
  lines.push(
    `Acabei de gerar o PDF completo com todo o escopo detalhado e estou enviando logo abaixo. Qualquer dúvida, fico à disposição!`
  );
  lines.push(`*${partner.displayName}* · Bora Digital Strategy (${partner.phoneDisplay})`);

  return `https://wa.me/${normalized}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function buildQuoteServiceLog(
  quote: QuoteProposal,
  totals: QuoteTotalsResult,
  author: string,
  now: Date = new Date()
): ServiceLog {
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const timestamp = `${day}/${month}/${year} ${hours}:${minutes}`;

  const itemTitles = quote.items
    .map((item) => item.title.trim())
    .filter(Boolean)
    .join(' + ');

  const summaryParts: string[] = [];
  if (totals.setupTotal > 0 || totals.setupItems.length > 0) {
    summaryParts.push(`Setup: ${formatCurrencyBRL(totals.setupTotal)}`);
  }
  if (totals.monthlyTotal > 0 || totals.monthlyItems.length > 0) {
    summaryParts.push(`Mensal: ${formatCurrencyBRL(totals.monthlyTotal)}/mês`);
  }
  if (totals.bonusItems.length > 0) {
    summaryParts.push(`${totals.bonusItems.length} cortesia(s)`);
  }

  const content = [
    `📄 Proposta ${quote.code} gerada em ${formatDateBR(quote.issueDate)} (${quote.status}).`,
    summaryParts.length > 0 ? `Valores: ${summaryParts.join(' · ')}.` : null,
    itemTitles ? `Escopo: ${itemTitles}.` : null,
  ]
    .filter(Boolean)
    .join('\n');

  return {
    id: generateUuid(),
    timestamp,
    author: author || quote.author || 'Cláudio',
    contactType: 'Pessoal',
    targetStatus: 'Reunião / Proposta',
    scheduledBadge: `📄 Orçamento ${quote.code}`,
    content,
  };
}

export function shouldAutoAdvanceLeadToProposal(status: Lead['status']): boolean {
  return (
    status === 'Para Prospectar' ||
    status === 'Interesse / Conversa' ||
    status === 'Agendados'
  );
}
