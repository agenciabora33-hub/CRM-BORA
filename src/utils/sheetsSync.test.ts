import test from 'node:test';
import assert from 'node:assert/strict';
import { APPS_SCRIPT_CODE } from './appsScriptTemplate';
import { Lead } from '../types/crm';
import {
  formatDirectFetchError,
  isValidAppsScriptUrl,
  normalizeRemoteSettings,
  parseWorkspaceResponse,
  serializePayloadForSheets,
  validateAppsScriptUrl,
} from './sheetsSync';

test('validateAppsScriptUrl accepts valid /exec Apps Script URLs', () => {
  const res = validateAppsScriptUrl('https://script.google.com/macros/s/AKfycbx123/exec');
  assert.equal(res.valid, true);
  assert.equal(isValidAppsScriptUrl('https://script.google.com/a/macros/empresa.com/s/AKfy/exec'), true);
});

test('validateAppsScriptUrl rejects docs.google.com spreadsheet URLs with clear Portuguese message', () => {
  const res = validateAppsScriptUrl('https://docs.google.com/spreadsheets/d/12345/edit');
  assert.equal(res.valid, false);
  if (!res.valid) {
    assert.match(res.reason, /Apps Script/i);
  }
});

test('validateAppsScriptUrl rejects /dev test URLs with clear Portuguese message', () => {
  const res = validateAppsScriptUrl('https://script.google.com/macros/s/AKfycbx123/dev');
  assert.equal(res.valid, false);
  if (!res.valid) {
    assert.match(res.reason, /\/exec/);
  }
});

test('formatDirectFetchError never exposes raw Failed to fetch text', () => {
  const err = formatDirectFetchError(new TypeError('Failed to fetch'));
  assert.doesNotMatch(err.message, /Failed to fetch/);
  assert.match(err.message, /Qualquer pessoa/);
});

test('normalizeRemoteSettings validates and normalizes shared agency settings safely', () => {
  assert.equal(normalizeRemoteSettings(null), null);
  assert.equal(normalizeRemoteSettings({}), null);

  const normalized = normalizeRemoteSettings({
    companyName: '  Bora Digital  ',
    logoUrl: ' /logo.jpg ',
    teamMembers: ['Gabriel', ''],
    updatedAt: '2026-11-13T10:00:00.000Z',
  });

  assert.deepEqual(normalized, {
    companyName: 'Bora Digital',
    logoUrl: '/logo.jpg',
    teamMembers: ['Gabriel', 'Elis'],
    updatedAt: '2026-11-13T10:00:00.000Z',
  });
});

test('APPS_SCRIPT_CODE supports JSONP callback, header migration, serviceLogs, and Config settings sync', () => {
  assert.match(APPS_SCRIPT_CODE, /e\.parameter\.callback/);
  assert.match(APPS_SCRIPT_CODE, /ContentService\.MimeType\.JAVASCRIPT/);
  assert.match(APPS_SCRIPT_CODE, /missingHeaders/);
  assert.match(APPS_SCRIPT_CODE, /'serviceLogs'/);
  assert.match(APPS_SCRIPT_CODE, /typeof val === 'string'/);
  assert.match(APPS_SCRIPT_CODE, /JSON\.stringify\(logs\)/);
  assert.match(APPS_SCRIPT_CODE, /CONFIG_SHEET_NAME = 'Config'/);
  assert.match(APPS_SCRIPT_CODE, /syncSettings/);
  assert.match(APPS_SCRIPT_CODE, /readRemoteSettings/);
  assert.match(APPS_SCRIPT_CODE, /'meetingTime'/);
  assert.match(APPS_SCRIPT_CODE, /'prototypeStatus'/);
  assert.match(APPS_SCRIPT_CODE, /'prototypeChecklist'/);
  assert.match(APPS_SCRIPT_CODE, /'whatsappCount'/);
  assert.match(APPS_SCRIPT_CODE, /'inPersonCount'/);
  assert.match(APPS_SCRIPT_CODE, /HEADER_ALIASES/);
  assert.match(APPS_SCRIPT_CODE, /resolveCanonicalField/);
  assert.match(APPS_SCRIPT_CODE, /history_json/);
  assert.match(APPS_SCRIPT_CODE, /anotacoes/);
});

test('serializePayloadForSheets encodes serviceLogs as JSON string for create, update, and syncAll', () => {
  const lead: Lead = {
    id: 'lead-1',
    createdAt: '2026-11-24T10:00:00.000Z',
    updatedAt: '2026-11-24T12:00:00.000Z',
    owner: 'Elis',
    companyName: 'FB Climatização',
    contactName: 'Fernando',
    phone: '11999990000',
    websiteOrSocial: '',
    websiteUrl: '',
    googleBusinessUrl: '',
    instagramUrl: '',
    facebookUrl: '',
    otherSocialUrl: '',
    niche: 'Climatização',
    status: 'Agendados',
    callCount: 1,
    estimatedValue: 2500,
    nextFollowUp: '',
    notes: 'Anotação de teste',
    serviceLogs: [
      {
        id: 'log-1',
        timestamp: '24/11/2026 12:00',
        author: 'Elis',
        contactType: 'WhatsApp',
        targetStatus: 'Agendados',
        content: 'Primeiro contato via WhatsApp',
      },
    ],
  };

  const updatePayload = serializePayloadForSheets({ action: 'update', lead }) as {
    lead: {
      serviceLogs: unknown;
      prototypeChecklist: unknown;
      notes: string;
      websiteOrSocial: string;
      callCount: number;
      whatsappCount: number;
      inPersonCount: number;
      updatedAt: string;
    };
  };
  assert.equal(typeof updatePayload.lead.serviceLogs, 'string');
  assert.equal(typeof updatePayload.lead.prototypeChecklist, 'string');
  assert.equal(updatePayload.lead.notes, 'Anotação de teste');
  assert.equal(updatePayload.lead.callCount, 1);
  assert.equal(updatePayload.lead.whatsappCount, 1);
  assert.equal(updatePayload.lead.inPersonCount, 0);
  assert.equal(updatePayload.lead.updatedAt, '2026-11-24T12:00:00.000Z');
  assert.doesNotMatch(String(updatePayload.lead.serviceLogs), /\[object Object\]/);
  assert.doesNotMatch(String(updatePayload.lead.prototypeChecklist), /\[object Object\]/);
  const parsed = JSON.parse(String(updatePayload.lead.serviceLogs));
  assert.equal(parsed[0].author, 'Elis');

  const syncAllPayload = serializePayloadForSheets({ action: 'syncAll', leads: [lead] }) as {
    leads: Array<{ serviceLogs: unknown; prototypeChecklist: unknown; whatsappCount: number }>;
  };
  assert.equal(typeof syncAllPayload.leads[0].serviceLogs, 'string');
  assert.equal(typeof syncAllPayload.leads[0].prototypeChecklist, 'string');
  assert.equal(syncAllPayload.leads[0].whatsappCount, 1);
});

test('parseWorkspaceResponse handles aliased/case-insensitive history columns and detects corrupted cells safely', () => {
  const workspace = parseWorkspaceResponse(
    {
      ok: true,
      leads: [
        {
          id: 'lead-shared-1',
          companyName: 'Auto Center Bora',
          owner: 'Cláudio',
          History_JSON: JSON.stringify([
            {
              id: 'log-c1',
              timestamp: '12/12/2026 09:30',
              author: 'Cláudio',
              contactType: 'Ligação',
              content: 'Contato inicial feito',
              targetStatus: 'Interesse / Conversa',
            },
          ]),
          anotacoes: 'Briefing inicial importante',
          diagnostico: 'Sem Site',
          updatedAt: '2026-12-12T09:30:00.000Z',
        },
        {
          id: 'lead-corrupted-1',
          companyName: 'Loja Corrompida',
          History_JSON: '[object Object]',
        },
      ],
    },
    'Elis'
  );

  assert.equal(workspace.hasServiceLogsColumn, true);
  assert.equal(workspace.leads.length, 2);
  assert.equal(workspace.leads[0].serviceLogs?.length, 1);
  assert.equal(workspace.leads[0].serviceLogs?.[0].author, 'Cláudio');
  assert.equal(workspace.leads[0].notes, 'Briefing inicial importante');
  assert.equal(workspace.leads[0].websiteOrSocial, 'Sem Site');
  assert.deepEqual(workspace.unparsedServiceLogIds, ['lead-corrupted-1']);
});


