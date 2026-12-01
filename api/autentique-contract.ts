import { generateOfficialContractPdf } from './_contractPdf';

export interface ApiRequestLike {
  method?: string;
  body?: unknown;
}

export interface ApiResponseLike {
  status: (code: number) => ApiResponseLike;
  json: (payload: unknown) => void;
  setHeader?: (name: string, value: string) => void;
}

export interface ContractRequestPayload {
  leadId?: string;
  companyName?: string;
  clientLegalName: string;
  clientTaxId: string;
  clientEmail: string;
  clientAddress: string;
  scopeItems: string[];
  scopeNotes?: string;
  setupValue: number;
  monthlyFee: number;
}

const AUTENTIQUE_GRAPHQL_URL = 'https://api.autentique.com.br/v2/graphql';

function sanitizeDocumentSlug(raw: string): string {
  const cleaned = (raw || 'Contrato')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || 'Contrato';
}

export function validateContractRequestBody(
  rawBody: unknown
): { valid: true; data: ContractRequestPayload } | { valid: false; error: string } {
  let bodyObj: Record<string, unknown> | null = null;

  if (typeof rawBody === 'string') {
    try {
      bodyObj = JSON.parse(rawBody) as Record<string, unknown>;
    } catch {
      return { valid: false, error: 'Corpo da requisição JSON inválido.' };
    }
  } else if (rawBody && typeof rawBody === 'object' && !Array.isArray(rawBody)) {
    bodyObj = rawBody as Record<string, unknown>;
  }

  if (!bodyObj) {
    return { valid: false, error: 'Dados do contrato ausentes.' };
  }

  const clientLegalName = String(bodyObj.clientLegalName ?? '').trim();
  const clientTaxId = String(bodyObj.clientTaxId ?? '').trim();
  const clientEmail = String(bodyObj.clientEmail ?? '').trim();
  const clientAddress = String(bodyObj.clientAddress ?? '').trim();
  const companyName = String(bodyObj.companyName ?? '').trim();
  const leadId = String(bodyObj.leadId ?? '').trim();
  const scopeNotes = String(bodyObj.scopeNotes ?? '').trim();

  if (clientLegalName.length < 3 || clientLegalName.length > 200) {
    return { valid: false, error: 'Razão Social / Nome Completo é obrigatório (mínimo 3 caracteres).' };
  }

  const taxDigits = clientTaxId.replace(/\D/g, '');
  if (taxDigits.length !== 11 && taxDigits.length !== 14) {
    return { valid: false, error: 'CPF ou CNPJ inválido. Informe 11 ou 14 dígitos.' };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail) || clientEmail.length > 180) {
    return { valid: false, error: 'Informe um e-mail válido para envio do contrato.' };
  }

  if (clientAddress.length < 10 || clientAddress.length > 400) {
    return { valid: false, error: 'Informe o endereço completo do contratante.' };
  }

  const scopeItems = Array.isArray(bodyObj.scopeItems)
    ? bodyObj.scopeItems.map((s) => String(s ?? '').trim()).filter(Boolean).slice(0, 20)
    : [];

  const setupValue = Number(bodyObj.setupValue);
  if (!Number.isFinite(setupValue) || setupValue < 0 || setupValue > 10000000) {
    return { valid: false, error: 'Valor de setup inválido.' };
  }

  const monthlyFee = Number(bodyObj.monthlyFee || 0);
  if (!Number.isFinite(monthlyFee) || monthlyFee < 0 || monthlyFee > 1000000) {
    return { valid: false, error: 'Valor de mensalidade inválido.' };
  }

  return {
    valid: true,
    data: {
      leadId,
      companyName,
      clientLegalName,
      clientTaxId,
      clientEmail,
      clientAddress,
      scopeItems,
      scopeNotes,
      setupValue,
      monthlyFee,
    },
  };
}

interface AutentiqueSignatureNode {
  public_id?: string;
  name?: string;
  email?: string;
  link?: {
    short_link?: string | null;
  } | null;
}

interface AutentiqueGraphqlResponse {
  data?: {
    createDocument?: {
      id?: string;
      name?: string;
      created_at?: string;
      signatures?: AutentiqueSignatureNode[];
    } | null;
  };
  errors?: { message?: string }[];
}

export default async function handler(req: ApiRequestLike, res: ApiResponseLike) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Método não permitido. Use POST.' });
    return;
  }

  const validation = validateContractRequestBody(req.body);
  if (!validation.valid) {
    res.status(400).json({ ok: false, error: validation.error });
    return;
  }

  const payload = validation.data;
  const pdfResult = generateOfficialContractPdf({
    clientLegalName: payload.clientLegalName,
    clientTaxId: payload.clientTaxId,
    clientEmail: payload.clientEmail,
    clientAddress: payload.clientAddress,
    scopeItems: payload.scopeItems,
    scopeNotes: payload.scopeNotes,
    setupValue: payload.setupValue,
    monthlyFee: payload.monthlyFee,
  });

  const apiToken = (process.env.AUTENTIQUE_API_TOKEN || '').trim();
  if (!apiToken) {
    res.status(503).json({
      ok: false,
      missingToken: true,
      error:
        'A variável AUTENTIQUE_API_TOKEN não está configurada no servidor. Configure AUTENTIQUE_API_TOKEN nas variáveis de ambiente da Vercel (ou Secrets) para gerar e enviar o contrato via Autentique.',
    });
    return;
  }

  const isSandbox = process.env.AUTENTIQUE_SANDBOX === 'true';
  const agencyEmail = (process.env.AGENCIA_EMAIL || 'agenciabora33@gmail.com').trim();
  const { page, agencyX, agencyY, clientX, clientY } = pdfResult.signaturePositions;

  const signers: {
    name?: string;
    email: string;
    action: 'SIGN';
    positions: { x: string; y: string; z: number }[];
  }[] = [
    {
      name: payload.clientLegalName,
      email: payload.clientEmail,
      action: 'SIGN',
      positions: [{ x: clientX, y: clientY, z: page }],
    },
  ];

  if (
    agencyEmail &&
    agencyEmail.toLowerCase() !== payload.clientEmail.toLowerCase() &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(agencyEmail)
  ) {
    signers.push({
      name: 'Agência Bora Digital Strategy',
      email: agencyEmail,
      action: 'SIGN',
      positions: [{ x: agencyX, y: agencyY, z: page }],
    });
  }

  const docTitle = `Contrato Bora Digital - ${payload.companyName || payload.clientLegalName}`.slice(
    0,
    140
  );
  const fileName = `Contrato-Bora-${sanitizeDocumentSlug(
    payload.companyName || payload.clientLegalName
  )}.pdf`;

  const mutation = `
    mutation CreateDocumentMutation(
      $document: DocumentInput!
      $signers: [SignerInput!]!
      $file: Upload!
    ) {
      createDocument(
        sandbox: ${isSandbox ? 'true' : 'false'}
        document: $document
        signers: $signers
        file: $file
      ) {
        id
        name
        created_at
        signatures {
          public_id
          name
          email
          action {
            name
          }
          link {
            short_link
          }
        }
      }
    }
  `;

  const operations = JSON.stringify({
    query: mutation,
    variables: {
      document: {
        name: docTitle,
      },
      signers,
      file: null,
    },
  });

  const map = JSON.stringify({
    '0': ['variables.file'],
  });

  const formData = new FormData();
  formData.append('operations', operations);
  formData.append('map', map);
  formData.append(
    '0',
    new Blob([new Uint8Array(pdfResult.pdfBuffer)], { type: 'application/pdf' }),
    fileName
  );

  try {
    const upstream = await fetch(AUTENTIQUE_GRAPHQL_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
      },
      body: formData,
      signal: AbortSignal.timeout(30000),
    });

    const rawText = await upstream.text();
    let parsed: AutentiqueGraphqlResponse;
    try {
      parsed = JSON.parse(rawText) as AutentiqueGraphqlResponse;
    } catch {
      res.status(502).json({
        ok: false,
        error: `Resposta inesperada da API do Autentique (HTTP ${upstream.status}).`,
      });
      return;
    }

    if (!upstream.ok || (parsed.errors && parsed.errors.length > 0)) {
      const apiMsg =
        parsed.errors?.map((e) => e.message).filter(Boolean).join(' | ') ||
        `Erro HTTP ${upstream.status} no Autentique.`;
      res.status(502).json({
        ok: false,
        error: `Falha ao criar contrato no Autentique: ${apiMsg}`,
      });
      return;
    }

    const created = parsed.data?.createDocument;
    if (!created || !created.id) {
      res.status(502).json({
        ok: false,
        error: 'O Autentique não retornou os dados do documento criado.',
      });
      return;
    }

    const signatures = Array.isArray(created.signatures) ? created.signatures : [];
    const clientSig =
      signatures.find(
        (sig) => (sig.email || '').trim().toLowerCase() === payload.clientEmail.toLowerCase()
      ) || signatures[0];

    const agencySig = agencyEmail
      ? signatures.find(
          (sig) => (sig.email || '').trim().toLowerCase() === agencyEmail.toLowerCase()
        )
      : undefined;

    const shortLink =
      clientSig?.link?.short_link ||
      (clientSig?.public_id
        ? `https://app.autentique.com.br/assinar/${clientSig.public_id}`
        : '');

    const agencyShortLink =
      agencySig?.link?.short_link ||
      (agencySig?.public_id
        ? `https://app.autentique.com.br/assinar/${agencySig.public_id}`
        : '');

    if (!shortLink) {
      res.status(502).json({
        ok: false,
        error: 'Documento criado no Autentique, mas o link de assinatura não foi retornado.',
      });
      return;
    }

    res.status(200).json({
      ok: true,
      documentId: created.id,
      shortLink,
      agencyShortLink,
      sandbox: isSandbox,
      totalPages: pdfResult.totalPages,
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
    const msg = isTimeout
      ? 'Tempo limite excedido ao conectar com o Autentique (30s).'
      : err instanceof Error
        ? err.message
        : 'Erro de comunicação com o Autentique.';
    res.status(502).json({ ok: false, error: msg });
  }
}
