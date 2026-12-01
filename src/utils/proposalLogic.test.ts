import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OFFICIAL_BORA_PLANS,
  buildProposalWhatsAppShareUrl,
  buildPublicProposalApprovalUrl,
  buildPublicProposalUrl,
  calculateSetupInstallments,
  findMatchingOfficialPlan,
  formatCpfCnpjMask,
  normalizeContractStatus,
  normalizeProposalScopes,
  resolvePublicProposalAutoApproveFromLocation,
  resolvePublicProposalIdFromLocation,
  validateFiscalQualification,
} from './proposalLogic';
import { computePdfLinkPlacement } from './quotePdf';
import { generateOfficialContractPdf } from '../../api/_contractPdf';
import handler, {
  ApiResponseLike,
  validateContractRequestBody,
} from '../../api/autentique-contract';

test('OFFICIAL_BORA_PLANS exposes the 3 exact official Bora Digital Strategy plans and 2x setup splits', () => {
  assert.equal(OFFICIAL_BORA_PLANS.length, 3);

  const [p1, p2, p3] = OFFICIAL_BORA_PLANS;
  assert.equal(p1.id, 'essencial');
  assert.equal(p1.setupValue, 1799);
  assert.equal(p1.monthlyFee, 247);
  assert.equal(calculateSetupInstallments(p1.setupValue).entry50, 899.5);

  assert.equal(p2.id, 'busca-local');
  assert.equal(p2.setupValue, 1999);
  assert.equal(p2.monthlyFee, 697);
  assert.equal(calculateSetupInstallments(p2.setupValue).entry50, 999.5);

  assert.equal(p3.id, 'aceleracao-maxima');
  assert.equal(p3.setupValue, 2499);
  assert.equal(p3.monthlyFee, 997);
  assert.equal(calculateSetupInstallments(p3.setupValue).entry50, 1249.5);

  assert.equal(findMatchingOfficialPlan(1799, 247)?.id, 'essencial');
  assert.equal(findMatchingOfficialPlan(1999, 697)?.id, 'busca-local');
  assert.equal(findMatchingOfficialPlan(2499, 997)?.id, 'aceleracao-maxima');
  assert.equal(findMatchingOfficialPlan(1850, 247), null);
});

test('formatCpfCnpjMask formats CPF (11 digits) and CNPJ (14 digits)', () => {
  assert.equal(formatCpfCnpjMask('12345678901'), '123.456.789-01');
  assert.equal(formatCpfCnpjMask('12345678000199'), '12.345.678/0001-99');
  assert.equal(formatCpfCnpjMask('33.630.895/0001-05extra'), '33.630.895/0001-05');
});

test('validateFiscalQualification rejects invalid inputs and accepts complete fiscal data', () => {
  const invalid = validateFiscalQualification({
    clientLegalName: 'AB',
    clientTaxId: '123',
    clientEmail: 'email-invalido',
    clientAddress: 'Rua 1',
  });
  assert.equal(invalid.valid, false);
  if (!invalid.valid) {
    assert.ok(invalid.errors.clientLegalName);
    assert.ok(invalid.errors.clientTaxId);
    assert.ok(invalid.errors.clientEmail);
    assert.ok(invalid.errors.clientAddress);
  }

  const valid = validateFiscalQualification({
    clientLegalName: 'Clínica Odontológica Sorriso Vital Ltda',
    clientTaxId: '12.345.678/0001-99',
    clientEmail: 'contato@sorrisovital.com.br',
    clientAddress: 'Av. Júlio de Castilhos, 1250, Centro, Caxias do Sul/RS, CEP 95010-000',
  });
  assert.deepEqual(valid, { valid: true });
});

test('calculateSetupInstallments splits 50/50 preserving total sum', () => {
  assert.deepEqual(calculateSetupInstallments(5000), {
    total: 5000,
    entry50: 2500,
    delivery50: 2500,
  });

  const odd = calculateSetupInstallments(1999);
  assert.equal(odd.entry50 + odd.delivery50, 1999);
});

test('public proposal URL helpers build, resolve, and detect ?acao=aprovar routes', () => {
  const url = buildPublicProposalUrl('seed-lead-1', 'https://crm-bora-km5j.vercel.app');
  assert.equal(url, 'https://crm-bora-km5j.vercel.app/?proposta=seed-lead-1');

  const approvalUrl = buildPublicProposalApprovalUrl(
    'seed-lead-1',
    'https://crm-bora-km5j.vercel.app'
  );
  assert.equal(approvalUrl, 'https://crm-bora-km5j.vercel.app/?proposta=seed-lead-1&acao=aprovar');

  assert.equal(
    resolvePublicProposalIdFromLocation('?proposta=lead-abc-123', '/'),
    'lead-abc-123'
  );
  assert.equal(
    resolvePublicProposalIdFromLocation('', '/proposta/lead-xyz-999'),
    'lead-xyz-999'
  );
  assert.equal(resolvePublicProposalIdFromLocation('?view=quotes', '/'), null);

  assert.equal(resolvePublicProposalAutoApproveFromLocation('?proposta=seed-lead-1&acao=aprovar'), true);
  assert.equal(resolvePublicProposalAutoApproveFromLocation('?proposta=seed-lead-1&acao=APROVAR'), true);
  assert.equal(resolvePublicProposalAutoApproveFromLocation('?proposta=seed-lead-1'), false);
});

test('computePdfLinkPlacement maps DOM px rect to A4 mm page and bounds for single and multi-page PDFs', () => {
  // Single page A4 (794px -> 210mm, height 297mm)
  const singlePage = computePdfLinkPlacement(
    { x: 40, y: 920, width: 714, height: 64 },
    794,
    210,
    297,
    1
  );
  assert.ok(singlePage);
  assert.equal(singlePage.pageNumber, 1);
  assert.ok(singlePage.xMm > 10 && singlePage.xMm < 12);
  assert.ok(singlePage.wMm > 180 && singlePage.wMm < 195);
  assert.ok(singlePage.yMm > 235 && singlePage.yMm < 250);
  assert.ok(singlePage.hMm > 15 && singlePage.hMm < 18);

  // Multi-page: CTA pushed below page 1 height (~1123px = 297mm)
  const secondPage = computePdfLinkPlacement(
    { x: 40, y: 1240, width: 714, height: 70 },
    794,
    210,
    297,
    2
  );
  assert.ok(secondPage);
  assert.equal(secondPage.pageNumber, 2);
  assert.ok(secondPage.yMm > 25 && secondPage.yMm < 40);

  // Invalid dimensions return null
  assert.equal(computePdfLinkPlacement({ x: 0, y: 0, width: 0, height: 50 }, 794, 210, 297, 1), null);
});

test('normalizeContractStatus and normalizeProposalScopes sanitize defaults safely', () => {
  assert.equal(normalizeContractStatus('invalid'), 'not_sent');
  assert.equal(normalizeContractStatus('contract_generated'), 'contract_generated');

  const defaultScopes = normalizeProposalScopes(undefined);
  assert.equal(defaultScopes.length, 2);

  const parsedJsonScopes = normalizeProposalScopes('["Site Institucional","SEO Local"]');
  assert.deepEqual(parsedJsonScopes, ['Site Institucional', 'SEO Local']);
});

test('buildProposalWhatsAppShareUrl includes lead summary and proposal URL', () => {
  const wa = buildProposalWhatsAppShareUrl(
    {
      id: 'seed-lead-1',
      companyName: 'Clínica Sorriso Vital',
      contactName: 'Dra. Camila',
      phone: '(54) 99988-7766',
      estimatedValue: 5000,
      proposalMonthlyFee: 350,
    },
    'https://crm-bora-km5j.vercel.app/?proposta=seed-lead-1'
  );

  assert.ok(wa);
  assert.ok(wa.startsWith('https://wa.me/5554999887766?text='));
  const decoded = decodeURIComponent(wa.split('?text=')[1]);
  assert.ok(decoded.includes('Clínica Sorriso Vital'));
  assert.ok(decoded.includes('https://crm-bora-km5j.vercel.app/?proposta=seed-lead-1'));
});

test('generateOfficialContractPdf produces valid multi-page PDF buffer and last-page signature positions', () => {
  const result = generateOfficialContractPdf({
    clientLegalName: 'Clínica Odontológica Sorriso Vital Ltda',
    clientTaxId: '12.345.678/0001-99',
    clientEmail: 'contato@sorrisovital.com.br',
    clientAddress: 'Rua Sinimbu, 1450, Centro, Caxias do Sul/RS, CEP 95020-000',
    scopeItems: [
      'Criação de Site Institucional / Landing Page de Alta Conversão',
      'Otimização e Posicionamento Google Business Profile (GBP)',
      'SEO Local & Copywriting Estratégico',
    ],
    scopeNotes: 'Página dedicada para implantes dentários.',
    setupValue: 5000,
    monthlyFee: 350,
    referenceDate: new Date('2026-03-10T15:00:00Z'),
  });

  const header = Buffer.from(result.pdfBuffer.slice(0, 5)).toString('ascii');
  assert.equal(header, '%PDF-');
  assert.ok(result.totalPages >= 2);
  assert.equal(result.signaturePositions.page, result.totalPages);
  assert.ok(result.formattedDate.includes('2026'));
});

test('validateContractRequestBody and handler enforce validation and missing token guard', async () => {
  const badBody = validateContractRequestBody({ clientLegalName: 'A' });
  assert.equal(badBody.valid, false);

  const validBody = validateContractRequestBody({
    leadId: 'seed-lead-1',
    companyName: 'Sorriso Vital',
    clientLegalName: 'Sorriso Vital Ltda',
    clientTaxId: '12.345.678/0001-99',
    clientEmail: 'contato@sorrisovital.com.br',
    clientAddress: 'Rua Sinimbu, 1450, Centro, Caxias do Sul/RS',
    scopeItems: ['Site Institucional'],
    setupValue: 5000,
    monthlyFee: 350,
  });
  assert.equal(validBody.valid, true);

  const createMockRes = () => {
    let statusCode = 0;
    let jsonPayload: unknown = null;
    const res: ApiResponseLike = {
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(payload: unknown) {
        jsonPayload = payload;
      },
    };
    return { res, getResult: () => ({ statusCode, jsonPayload }) };
  };

  // Non-POST returns 405
  const methodMock = createMockRes();
  await handler({ method: 'GET' }, methodMock.res);
  assert.equal(methodMock.getResult().statusCode, 405);

  // Invalid payload returns 400
  const invalidMock = createMockRes();
  await handler({ method: 'POST', body: { clientLegalName: 'X' } }, invalidMock.res);
  assert.equal(invalidMock.getResult().statusCode, 400);

  // Missing AUTENTIQUE_API_TOKEN returns 503 missingToken: true
  const prevToken = process.env.AUTENTIQUE_API_TOKEN;
  delete process.env.AUTENTIQUE_API_TOKEN;
  try {
    const missingTokenMock = createMockRes();
    await handler(
      {
        method: 'POST',
        body: {
          clientLegalName: 'Sorriso Vital Ltda',
          clientTaxId: '12.345.678/0001-99',
          clientEmail: 'contato@sorrisovital.com.br',
          clientAddress: 'Rua Sinimbu, 1450, Centro, Caxias do Sul/RS',
          scopeItems: ['Site Institucional'],
          setupValue: 5000,
          monthlyFee: 350,
        },
      },
      missingTokenMock.res
    );
    const result = missingTokenMock.getResult();
    assert.equal(result.statusCode, 503);
    assert.deepEqual((result.jsonPayload as { missingToken?: boolean }).missingToken, true);
  } finally {
    if (prevToken !== undefined) {
      process.env.AUTENTIQUE_API_TOKEN = prevToken;
    }
  }
});
