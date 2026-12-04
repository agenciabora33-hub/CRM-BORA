import test from 'node:test';
import assert from 'node:assert/strict';
import { Lead } from '../types/crm';
import {
  BORA_SERVICE_CATALOG,
  buildLeadProposalDocumentQuote,
  buildQuoteFilename,
  buildQuoteServiceLog,
  buildQuoteWhatsAppUrl,
  calculateQuoteTotals,
  createBlankQuote,
  createDraftQuoteFromLead,
  extractDeliverablesForLeadScopes,
  formatValidityLabel,
  generateQuoteCode,
  instantiateCatalogItems,
  resolvePartnerContact,
  shouldAutoAdvanceLeadToProposal,
} from './quoteLogic';

test('BORA_SERVICE_CATALOG includes all 10 official Bora services and the 3 official combos', () => {
  assert.equal(BORA_SERVICE_CATALOG.length, 10);

  const c1 = calculateQuoteTotals(instantiateCatalogItems('combo-1-essencial'));
  assert.equal(c1.setupTotal, 1799);
  assert.equal(c1.monthlyTotal, 247);

  const c2 = calculateQuoteTotals(instantiateCatalogItems('combo-2-busca-local'));
  assert.equal(c2.setupTotal, 1999);
  assert.equal(c2.monthlyTotal, 697);

  const c3 = calculateQuoteTotals(instantiateCatalogItems('combo-3-aceleracao-maxima'));
  assert.equal(c3.setupTotal, 2499);
  assert.equal(c3.monthlyTotal, 997);
});

test('resolvePartnerContact returns exact phones for Cláudio and Elizandra', () => {
  const claudio = resolvePartnerContact('Cláudio');
  assert.equal(claudio.displayName, 'Cláudio');
  assert.equal(claudio.phoneDisplay, '(54) 98116-4282');

  const elis = resolvePartnerContact('Elis');
  assert.equal(elis.displayName, 'Elizandra');
  assert.equal(elis.phoneDisplay, '(54) 99183-9276');

  const elizandra = resolvePartnerContact('Elizandra');
  assert.equal(elizandra.displayName, 'Elizandra');
  assert.equal(elizandra.phoneDisplay, '(54) 99183-9276');
});

test('generateQuoteCode produces sequential BDS-AAAAMMDD-XX codes for the same date', () => {
  const ref = new Date(2026, 4, 10, 14, 0, 0);
  assert.equal(generateQuoteCode([], ref), 'BDS-20260510-01');
  assert.equal(
    generateQuoteCode([{ code: 'BDS-20260510-01' }, { code: 'BDS-20260510-03' }], ref),
    'BDS-20260510-04'
  );
  assert.equal(generateQuoteCode([{ code: 'BDS-20260509-09' }], ref), 'BDS-20260510-01');
});

test('calculateQuoteTotals separates setup, monthly, bonus, and applies fixed/percent discounts safely', () => {
  const comboItems = instantiateCatalogItems('combo-2-busca-local');
  const totalsNoDiscount = calculateQuoteTotals(comboItems);
  assert.equal(totalsNoDiscount.setupSubtotal, 1999);
  assert.equal(totalsNoDiscount.setupTotal, 1999);
  assert.equal(totalsNoDiscount.monthlySubtotal, 697);
  assert.equal(totalsNoDiscount.monthlyTotal, 697);
  assert.equal(totalsNoDiscount.opportunityValue, 2696);

  const totalsWithDiscounts = calculateQuoteTotals(
    comboItems,
    { type: 'fixed', value: 199 },
    { type: 'percent', value: 10 }
  );
  assert.equal(totalsWithDiscounts.setupDiscountAmount, 199);
  assert.equal(totalsWithDiscounts.setupTotal, 1800);
  assert.equal(totalsWithDiscounts.monthlyDiscountAmount, 69.7);
  assert.equal(totalsWithDiscounts.monthlyTotal, 627.3);

  // Discount cannot make total negative
  const totalsOverDiscount = calculateQuoteTotals(
    comboItems,
    { type: 'fixed', value: 99999 },
    { type: 'percent', value: 150 }
  );
  assert.equal(totalsOverDiscount.setupTotal, 0);
  assert.equal(totalsOverDiscount.monthlyTotal, 0);
});

test('createDraftQuoteFromLead pre-fills lead identity, segment, diagnostic, and matches official plans', () => {
  const lead: Lead = {
    id: 'lead-123',
    createdAt: '2026-05-01T10:00:00.000Z',
    updatedAt: '2026-05-01T10:00:00.000Z',
    owner: 'Cláudio',
    companyName: 'Clínica Serra Saúde',
    contactName: 'Dra. Marina',
    phone: '(54) 99911-2233',
    websiteOrSocial: 'Sem Site, GBP Desatualizado',
    websiteUrl: '',
    googleBusinessUrl: '',
    instagramUrl: '',
    facebookUrl: '',
    otherSocialUrl: '',
    niche: 'Clínica',
    status: 'Agendados',
    callCount: 2,
    estimatedValue: 1799,
    proposalMonthlyFee: 247,
    nextFollowUp: '2026-05-12',
    notes: 'Interesse em site + Google Maps',
  };

  const quote = createDraftQuoteFromLead(lead, [], 'Cláudio', new Date(2026, 4, 10));
  assert.equal(quote.leadId, 'lead-123');
  assert.equal(quote.clientCompany, 'Clínica Serra Saúde');
  assert.equal(quote.clientContact, 'Dra. Marina');
  assert.equal(quote.clientPhone, '(54) 99911-2233');
  assert.equal(quote.clientSegment, 'Clínica');
  assert.match(quote.diagnosticObjective, /Sem Site, GBP Desatualizado/);
  assert.match(quote.diagnosticObjective, /Interesse em site \+ Google Maps/);

  const totals = calculateQuoteTotals(quote.items);
  assert.equal(totals.setupTotal, 1799);
  assert.equal(totals.monthlyTotal, 247);

  const deliverables = extractDeliverablesForLeadScopes(quote.items);
  assert.ok(deliverables.length >= 3);
  assert.ok(deliverables.some((d) => d.includes('PRESENÇA ESSENCIAL')));
});

test('buildQuoteFilename sanitizes accents and spaces cleanly', () => {
  assert.equal(
    buildQuoteFilename('Clínica São João & Filhos!'),
    'Proposta-Bora-Digital-Clinica-Sao-Joao-Filhos.pdf'
  );
  assert.equal(buildQuoteFilename(''), 'Proposta-Bora-Digital-Cliente.pdf');
});

test('buildQuoteWhatsAppUrl formats executive summary with 2x setup split, phone normalization, and partner signature', () => {
  const quote = createBlankQuote([], 'Elis', new Date(2026, 4, 10));
  quote.clientCompany = 'Odonto Prime';
  quote.clientContact = 'Dr. Lucas';
  quote.clientPhone = '(54) 99123-4567';
  const totals = calculateQuoteTotals(quote.items);

  const url = buildQuoteWhatsAppUrl(quote, totals);
  assert.ok(url);
  assert.match(url!, /^https:\/\/wa\.me\/5554991234567\?text=/);
  const decoded = decodeURIComponent(url!.split('?text=')[1]);
  assert.match(decoded, /Dr\. Lucas/);
  assert.match(decoded, /Odonto Prime/);
  assert.match(decoded, /BDS-20260510-01/);
  assert.match(decoded, /Total Setup/);
  assert.match(decoded, /2x de R\$\s?999,50/);
  assert.match(decoded, /Total Mensal/);
  assert.match(decoded, /Elizandra/);
  assert.match(decoded, /\(54\) 99183-9276/);
});

test('buildQuoteServiceLog and shouldAutoAdvanceLeadToProposal work as expected', () => {
  const quote = createBlankQuote([], 'Cláudio', new Date(2026, 4, 10));
  quote.status = 'Enviado';
  const totals = calculateQuoteTotals(quote.items);
  const log = buildQuoteServiceLog(quote, totals, 'Cláudio', new Date(2026, 4, 10, 15, 30));

  assert.equal(log.scheduledBadge, `📄 Orçamento ${quote.code}`);
  assert.equal(log.targetStatus, 'Reunião / Proposta');
  assert.match(log.content, /Setup:/);
  assert.match(log.content, /Mensal:/);

  assert.equal(shouldAutoAdvanceLeadToProposal('Para Prospectar'), true);
  assert.equal(shouldAutoAdvanceLeadToProposal('Interesse / Conversa'), true);
  assert.equal(shouldAutoAdvanceLeadToProposal('Agendados'), true);
  assert.equal(shouldAutoAdvanceLeadToProposal('Reunião / Proposta'), false);
  assert.equal(shouldAutoAdvanceLeadToProposal('Fechado (Ganho)'), false);
  assert.equal(shouldAutoAdvanceLeadToProposal('Perdido'), false);
});

test('formatValidityLabel calculates preset expiration dates in pt-BR format', () => {
  assert.equal(formatValidityLabel('2026-05-10', '15', ''), '15 dias (até 25/05/2026)');
  assert.equal(formatValidityLabel('2026-05-10', 'custom', 'Válida até sexta-feira'), 'Válida até sexta-feira');
});

test('buildLeadProposalDocumentQuote reflects lead custom scopes, notes, and official plan pricing', () => {
  const customLead: Lead = {
    id: 'lead-custom-pdf',
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-04T10:00:00.000Z',
    owner: 'Elis',
    companyName: 'Metalúrgica Alpha',
    contactName: 'Roberto',
    phone: '(54) 99123-0000',
    websiteOrSocial: 'Site Antigo/Ruim',
    websiteUrl: '',
    googleBusinessUrl: '',
    instagramUrl: '',
    facebookUrl: '',
    otherSocialUrl: '',
    niche: 'Indústria',
    status: 'Agendados',
    callCount: 2,
    estimatedValue: 2200,
    proposalMonthlyFee: 450,
    proposalScopes: ['Site institucional bilíngue', 'Integração catálogo PDF'],
    proposalScopeNotes: 'Entrega prioritária em 10 dias.',
    clientAddress: 'Caxias do Sul / RS',
    nextFollowUp: '2026-12-10',
    notes: 'Precisa de catálogo de peças.',
  };

  const docQuote = buildLeadProposalDocumentQuote(customLead, 'Elis', new Date(2026, 11, 4));
  const totals = calculateQuoteTotals(docQuote.items);
  assert.equal(docQuote.leadId, 'lead-custom-pdf');
  assert.equal(docQuote.clientLocation, 'Caxias do Sul / RS');
  assert.equal(docQuote.generalNotes, 'Entrega prioritária em 10 dias.');
  assert.equal(totals.setupTotal, 2200);
  assert.equal(totals.monthlyTotal, 450);
  assert.match(docQuote.items[0].deliverables, /Site institucional bilíngue/);
});


