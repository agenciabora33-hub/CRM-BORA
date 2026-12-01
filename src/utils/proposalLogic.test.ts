import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildProposalWhatsAppShareUrl,
  buildPublicProposalUrl,
  calculateSetupInstallments,
  formatCpfCnpjMask,
  normalizeContractStatus,
  normalizeProposalScopes,
  resolvePublicProposalIdFromLocation,
  validateFiscalQualification,
} from './proposalLogic';
import { generateOfficialContractPdf } from '../../api/_contractPdf';
import handler, {
  ApiResponseLike,
  validateContractRequestBody,
} from '../../api/autentique-contract';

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

test('public proposal URL helpers build and resolve both query and path routes', () => {
  const url = buildPublicProposalUrl('seed-lead-1', 'https://crm-bora-km5j.vercel.app');
  assert.equal(url, 'https://crm-bora-km5j.vercel.app/?proposta=seed-lead-1');

  assert.equal(
    resolvePublicProposalIdFromLocation('?proposta=lead-abc-123', '/'),
    'lead-abc-123'
  );
  assert.equal(
    resolvePublicProposalIdFromLocation('', '/proposta/lead-xyz-999'),
    'lead-xyz-999'
  );
  assert.equal(resolvePublicProposalIdFromLocation('?view=quotes', '/'), null);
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
