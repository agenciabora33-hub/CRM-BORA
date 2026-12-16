import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendDatedNote,
  buildNicheCatalog,
  buildCallReturnWhatsAppUrl,
  buildMeetingReminderWhatsAppUrl,
  buildQuickNoAnswerOutcome,
  buildQuickNotInterestedOutcome,
  buildQuickPositiveInterestOutcome,
  buildSmartAgendaGroups,
  buildSmartUnifiedAgendaGroups,
  buildWhatsAppUrl,
  composeDiagnosticValue,
  computeDashboardMetrics,
  computeLeadInteractionStats,
  detectDigitalPresenceTarget,
  filterAgendaItems,
  filterLeads,
  filterUnifiedAgendaItems,
  formatAgendaDayBadge,
  formatCompactLeadSubline,
  formatCurrencyBRL,
  formatDateBR,
  formatPhoneMaskBR,
  generateCsvContent,
  getAgendaDiagnosticSummary,
  getAgendaQuickCounts,
  getCardPrimaryStatusBadge,
  getFollowUpAlerts,
  getFollowUpUrgency,
  getLastContactInfo,
  getMeetingRadarSummary,
  getNextPrototypeStatus,
  getOwnerInitial,
  getUnifiedAgendaCounts,
  getUnifiedAgendaItems,
  mergeLeadBeforeSheetPush,
  mergeLocalMutationWithLatest,
  mergeRemoteLeads,
  mergeServiceLogsById,
  NEW_PROSPECT_DIAGNOSTIC_TAGS,
  normalizeCustomLinks,
  normalizeDiagnosticDisplay,
  normalizeExternalUrl,
  normalizeLeadFromRemote,
  parseDiagnosticValue,
  shouldUnlockMeetingAndProposal,
  toggleDiagnosticTag,
} from './crmLogic';
import { LEAD_STATUSES, Lead } from '../types/crm';

const sampleLeads: Lead[] = [
  {
    id: '1',
    createdAt: '2026-11-10T10:00:00.000Z',
    updatedAt: '2026-11-12T10:00:00.000Z',
    owner: 'Ana',
    companyName: 'Clínica Vida',
    contactName: 'Dr. João',
    phone: '(11) 99999-1234',
    websiteOrSocial: '@clinicavida',
    websiteUrl: 'https://clinicavida.com.br',
    googleBusinessUrl: '',
    instagramUrl: 'https://instagram.com/clinicavida',
    facebookUrl: '',
    otherSocialUrl: '',
    niche: 'Clínica',
    status: 'Proposta Enviada',
    callCount: 3,
    estimatedValue: 5000,
    nextFollowUp: '2026-11-13',
    notes: 'Interessado em agendamento online',
  },
  {
    id: '2',
    createdAt: '2026-11-08T10:00:00.000Z',
    updatedAt: '2026-11-11T10:00:00.000Z',
    owner: 'Bruno',
    companyName: 'Bistrô Central',
    contactName: 'Mariana',
    phone: '5511988887777',
    websiteOrSocial: 'Não possui site',
    websiteUrl: '',
    googleBusinessUrl: 'https://maps.google.com/?q=Bistro+Central',
    instagramUrl: '',
    facebookUrl: '',
    otherSocialUrl: '',
    niche: 'Restaurante',
    status: 'Agendados',
    callCount: 2,
    estimatedValue: 3000,
    nextFollowUp: '2026-11-11',
    notes: 'Cardápio digital',
  },
  {
    id: '3',
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-12T10:00:00.000Z',
    owner: 'Ana',
    companyName: 'Advocacia Silva',
    contactName: 'Dra. Paula',
    phone: '(21) 98111-2233',
    websiteOrSocial: 'site antigo',
    websiteUrl: '',
    googleBusinessUrl: '',
    instagramUrl: '',
    facebookUrl: '',
    otherSocialUrl: '',
    niche: 'Advocacia',
    status: 'Fechado (Ganho)',
    callCount: 4,
    estimatedValue: 4000,
    nextFollowUp: '2026-11-05',
    notes: 'Contrato assinado',
  },
];

const refDate = new Date('2026-11-13T12:00:00');

test('follow-up urgency classifies overdue, today, upcoming, and closed leads', () => {
  assert.equal(getFollowUpUrgency('2026-11-11', 'Agendados', refDate), 'overdue');
  assert.equal(getFollowUpUrgency('2026-11-13', 'Proposta Enviada', refDate), 'today');
  assert.equal(getFollowUpUrgency('2026-11-15', 'Para Prospectar', refDate), 'upcoming');
  assert.equal(getFollowUpUrgency('2026-11-25', 'Para Prospectar', refDate), 'future');
  assert.equal(getFollowUpUrgency('2026-11-05', 'Fechado (Ganho)', refDate), 'none');
  assert.equal(getFollowUpUrgency('2026-11-05', 'Perdido', refDate), 'none');
});

test('getFollowUpAlerts separates overdue and today leads, sorts cleanly, and ignores closed/future leads', () => {
  const leadsForAlerts: Lead[] = [
    ...sampleLeads,
    {
      ...sampleLeads[0],
      id: '4',
      companyName: 'Alfa Odonto',
      status: 'Para Prospectar',
      nextFollowUp: '2026-11-13',
    },
    {
      ...sampleLeads[0],
      id: '5',
      companyName: 'Zebra Imóveis',
      status: 'Interesse / Conversa',
      nextFollowUp: '2026-11-09',
    },
    {
      ...sampleLeads[0],
      id: '6',
      companyName: 'Perdido Antigo',
      status: 'Perdido',
      nextFollowUp: '2026-11-02',
    },
    {
      ...sampleLeads[0],
      id: '7',
      companyName: 'Futuro Ltda',
      status: 'Para Prospectar',
      nextFollowUp: '2026-11-20',
    },
    {
      ...sampleLeads[0],
      id: '8',
      companyName: 'Sem Data',
      status: 'Para Prospectar',
      nextFollowUp: '',
    },
  ];

  const alerts = getFollowUpAlerts(leadsForAlerts, refDate);
  assert.equal(alerts.totalCount, 4);
  assert.deepEqual(
    alerts.overdue.map((l) => l.id),
    ['5', '2']
  );
  assert.deepEqual(
    alerts.today.map((l) => l.id),
    ['4', '1']
  );
});

test('WhatsApp URL normalizes Brazilian phone numbers cleanly', () => {
  assert.equal(buildWhatsAppUrl('(11) 99999-1234'), 'https://wa.me/5511999991234');
  assert.equal(buildWhatsAppUrl('5511988887777'), 'https://wa.me/5511988887777');
  assert.equal(buildWhatsAppUrl('123'), null);
});

test('dates and BRL currency format properly', () => {
  assert.equal(formatDateBR('2026-11-13'), '13/11/2026');
  assert.equal(formatDateBR(''), '—');
  assert.match(formatCurrencyBRL(4800), /R\$\s*4\.800,00/);
});

test('appendDatedNote prepends dated entry with time and author cleanly', () => {
  const updated = appendDatedNote('Nota antiga', 'Ligação sem resposta', 'Cláudio', refDate);
  assert.equal(updated, '[13/11/2026 12:00 - Cláudio] Ligação sem resposta\nNota antiga');
});

test('filterLeads combines search, owner, status, and overdue filters', () => {
  assert.equal(
    filterLeads(sampleLeads, { search: 'Bistrô', owner: 'all', status: 'all', onlyOverdue: false }, refDate).length,
    1
  );
  assert.equal(
    filterLeads(sampleLeads, { search: '', owner: 'Ana', status: 'all', onlyOverdue: false }, refDate).length,
    2
  );
  assert.equal(
    filterLeads(sampleLeads, { search: '', owner: 'all', status: 'all', onlyOverdue: true }, refDate).length,
    1
  );
});

test('computeDashboardMetrics calculates KPIs, funnel, owner stats, and due follow-ups', () => {
  const metrics = computeDashboardMetrics(sampleLeads, ['Ana', 'Bruno'], refDate);
  assert.equal(metrics.totalLeads, 3);
  assert.equal(metrics.totalCalls, 9);
  assert.equal(metrics.negotiatingCount, 1);
  assert.equal(metrics.negotiatingValue, 5000);
  assert.equal(metrics.wonCount, 1);
  assert.equal(metrics.wonValue, 4000);
  assert.equal(metrics.conversionRate, 33.3);
  assert.equal(metrics.upcomingFollowUps.length, 2);
  assert.equal(metrics.upcomingFollowUps[0].id, '2');
  assert.equal(metrics.ownerData.find((o) => o.owner === 'Ana')?.calls, 7);
});

test('generateCsvContent and normalizeLeadFromRemote preserve lead fields', () => {
  const csv = generateCsvContent(sampleLeads);
  assert.ok(csv.includes('"Clínica Vida"'));
  const normalized = normalizeLeadFromRemote({ companyName: 'Teste', callCount: '5', status: 'Invalid' }, 'Ana');
  assert.equal(normalized.callCount, 5);
  assert.equal(normalized.status, 'Para Prospectar');
  assert.equal(normalized.owner, 'Ana');
  assert.equal(normalized.websiteUrl, '');
  assert.equal(normalized.googleBusinessUrl, '');

  const migratedLegacyStatus = normalizeLeadFromRemote(
    {
      companyName: 'Legacy Lead',
      status: 'Contato Feito',
      serviceLogs: [
        {
          id: 'log-legacy',
          timestamp: '20/11/2026 10:00',
          author: 'Cláudio',
          contactType: 'Ligação',
          targetStatus: 'Contato Feito',
          content: 'Contato antigo.',
        },
      ],
    },
    'Cláudio'
  );
  assert.equal(migratedLegacyStatus.status, 'Agendados');
  assert.equal(migratedLegacyStatus.serviceLogs?.[0].targetStatus, 'Agendados');
  assert.ok(
    LEAD_STATUSES.indexOf('Interesse / Conversa') < LEAD_STATUSES.indexOf('Agendados')
  );
  const migratedLegacyProposal = normalizeLeadFromRemote(
    {
      companyName: 'Legacy Proposal Lead',
      status: 'Proposta Enviada',
      serviceLogs: [
        {
          id: 'log-legacy-prop',
          timestamp: '20/11/2026 11:00',
          author: 'Elis',
          contactType: 'WhatsApp',
          targetStatus: 'Reunião / Proposta',
          content: 'Enviou proposta antiga.',
        },
      ],
    },
    'Elis'
  );
  assert.equal(migratedLegacyProposal.status, 'Proposta Enviada');
  assert.equal(migratedLegacyProposal.serviceLogs?.[0].targetStatus, 'Proposta Enviada');
});

test('normalizeExternalUrl handles full URLs, bare domains, and @handles', () => {
  assert.equal(normalizeExternalUrl('https://site.com.br'), 'https://site.com.br');
  assert.equal(normalizeExternalUrl('minhaempresa.com.br'), 'https://minhaempresa.com.br');
  assert.equal(normalizeExternalUrl('@agenciabora'), 'https://instagram.com/agenciabora');
  assert.equal(normalizeExternalUrl('   '), null);
});

test('normalizeLeadFromRemote preserves full serviceLogs metadata from JSON string or array', () => {
  const logs = [
    {
      id: 'log-1',
      timestamp: '17/11/2026 14:20',
      author: 'Cláudio',
      contactType: 'WhatsApp',
      targetStatus: 'Proposta Enviada',
      content: 'Enviou briefing completo por mensagem.',
    },
  ];

  const normalizedFromString = normalizeLeadFromRemote(
    {
      id: 'lead-10',
      companyName: 'Padaria Central',
      serviceLogs: JSON.stringify(logs),
    },
    'Elis'
  );

  assert.equal(normalizedFromString.serviceLogs?.length, 1);
  assert.equal(normalizedFromString.serviceLogs?.[0].contactType, 'WhatsApp');
  assert.equal(normalizedFromString.serviceLogs?.[0].targetStatus, 'Proposta Enviada');
  assert.equal(normalizedFromString.serviceLogs?.[0].author, 'Cláudio');
  assert.equal(normalizedFromString.serviceLogs?.[0].content, 'Enviou briefing completo por mensagem.');

  const csv = generateCsvContent([normalizedFromString]);
  assert.match(csv, /Registros de Atendimento/);
  assert.match(csv, /Enviou briefing completo por mensagem\./);
  assert.equal(
    filterLeads([normalizedFromString], { search: 'briefing completo' }).length,
    1
  );
});

test('mergeRemoteLeads preserves local serviceLogs when remote Sheet lacks serviceLogs column or local is newer', () => {
  const localLead: Lead = {
    ...sampleLeads[0],
    updatedAt: '2026-11-17T12:00:00.000Z',
    serviceLogs: [
      {
        id: 'log-local-1',
        timestamp: '17/11/2026 12:00',
        author: 'Cláudio',
        contactType: 'Pessoal',
        targetStatus: 'Proposta Enviada',
        content: 'Visita presencial concluída.',
      },
    ],
  };

  // Case 1: Remote Code.gs has not been updated yet (hasServiceLogsColumn = false)
  const remoteWithoutCol: Lead = {
    ...sampleLeads[0],
    updatedAt: '2026-11-17T12:05:00.000Z',
    serviceLogs: [],
  };
  const mergedLegacy = mergeRemoteLeads([localLead], [remoteWithoutCol], false);
  assert.equal(mergedLegacy[0].serviceLogs?.length, 1);
  assert.equal(mergedLegacy[0].serviceLogs?.[0].content, 'Visita presencial concluída.');

  // Case 2: Remote has serviceLogs column AND newer timestamp
  const remoteWithCol: Lead = {
    ...sampleLeads[0],
    updatedAt: '2026-11-17T12:10:00.000Z',
    serviceLogs: [
      {
        id: 'log-remote-2',
        timestamp: '17/11/2026 12:10',
        author: 'Elis',
        contactType: 'Ligação',
        targetStatus: 'Fechado (Ganho)',
        content: 'Fechou contrato!',
      },
    ],
  };
  const mergedWithCol = mergeRemoteLeads([localLead], [remoteWithCol], true);
  assert.equal(mergedWithCol[0].serviceLogs?.[0].id, 'log-remote-2');

  // Case 3: Local edit is strictly newer than remote (offline edit protection)
  const staleRemote: Lead = {
    ...sampleLeads[0],
    updatedAt: '2026-11-17T11:50:00.000Z',
    serviceLogs: [],
  };
  const mergedLocalNewer = mergeRemoteLeads([localLead], [staleRemote], true);
  assert.equal(mergedLocalNewer[0].serviceLogs?.[0].id, 'log-local-1');

  // Case 4: Both partners added distinct logs concurrently (local newer or equal timestamp merges remote log too)
  const newerLocalLead: Lead = {
    ...localLead,
    updatedAt: '2026-11-17T12:12:00.000Z',
  };
  const mergedConcurrent = mergeRemoteLeads([newerLocalLead], [remoteWithCol], true, {
    deletedLogIds: new Set<string>(),
  });
  assert.deepEqual(
    mergedConcurrent[0].serviceLogs?.map((l) => l.id),
    ['log-remote-2', 'log-local-1']
  );

  const sameTsLocalLead: Lead = {
    ...localLead,
    updatedAt: remoteWithCol.updatedAt,
  };
  const mergedSameTs = mergeRemoteLeads([sameTsLocalLead], [remoteWithCol], true, {
    deletedLogIds: new Set<string>(),
  });
  assert.deepEqual(
    mergedSameTs[0].serviceLogs?.map((l) => l.id),
    ['log-remote-2', 'log-local-1']
  );

  // Case 5: Remote has corrupted "[object Object]" cell (unparsedServiceLogIds), preserve valid local logs
  const corruptedRemote: Lead = {
    ...sampleLeads[0],
    updatedAt: '2026-11-17T12:20:00.000Z',
    serviceLogs: [],
  };
  const mergedCorrupted = mergeRemoteLeads([localLead], [corruptedRemote], true, {
    unparsedServiceLogIds: new Set([localLead.id]),
  });
  assert.equal(mergedCorrupted[0].serviceLogs?.length, 1);
  assert.equal(mergedCorrupted[0].serviceLogs?.[0].id, 'log-local-1');

  // Case 6: Intentional deletion on this device (deletedLogIds) is not resurrected by remote
  const mergedDeleted = mergeRemoteLeads(
    [{ ...localLead, serviceLogs: [] }],
    [remoteWithCol],
    true,
    { deletedLogIds: new Set(['log-remote-2']) }
  );
  assert.equal(mergedDeleted[0].serviceLogs?.length, 0);
});

test('mergeLeadBeforeSheetPush merges remote partner serviceLogs without overwriting them on save', () => {
  const localEdited: Lead = {
    ...sampleLeads[0],
    callCount: 1,
    serviceLogs: [
      {
        id: 'log-claudio',
        timestamp: '24/11/2026 15:00',
        author: 'Cláudio',
        contactType: 'Ligação',
        targetStatus: 'Proposta Enviada',
        content: 'Ligação feita por Cláudio.',
      },
    ],
  };

  const remoteFromElis: Lead = {
    ...sampleLeads[0],
    callCount: 1,
    serviceLogs: [
      {
        id: 'log-elis',
        timestamp: '24/11/2026 14:58',
        author: 'Elis',
        contactType: 'WhatsApp',
        targetStatus: 'Agendados',
        content: 'Mensagem enviada pela Elis.',
      },
    ],
  };

  const result = mergeLeadBeforeSheetPush(localEdited, remoteFromElis, new Set());
  assert.equal(result.gainedRemoteLogs, true);
  assert.equal(result.mergedLead.callCount, 2);
  assert.deepEqual(
    result.mergedLead.serviceLogs?.map((l) => l.id),
    ['log-claudio', 'log-elis']
  );

  // Respect deletedLogIds so an intentionally removed log isn't re-added on push
  const withDeleted = mergeLeadBeforeSheetPush(
    localEdited,
    remoteFromElis,
    new Set(['log-elis'])
  );
  assert.equal(withDeleted.gainedRemoteLogs, false);
  assert.deepEqual(
    withDeleted.mergedLead.serviceLogs?.map((l) => l.id),
    ['log-claudio']
  );
});

test('mergeLocalMutationWithLatest never loses newly saved logs against stale store snapshot and merges concurrent updates', () => {
  const oldLog = {
    id: 'log-old',
    timestamp: '24/11/2026 10:00',
    author: 'Cláudio',
    contactType: 'Ligação' as const,
    targetStatus: 'Agendados' as const,
    content: 'Primeiro contato.',
  };
  const newLog = {
    id: 'log-new',
    timestamp: '25/11/2026 09:30',
    author: 'Cláudio',
    contactType: 'WhatsApp' as const,
    targetStatus: 'Proposta Enviada' as const,
    content: 'Atendimento real salvo no Sheets.',
  };
  const storeExtraLog = {
    id: 'log-partner-sync',
    timestamp: '25/11/2026 09:31',
    author: 'Elis',
    contactType: 'Pessoal' as const,
    targetStatus: 'Proposta Enviada' as const,
    content: 'Visita confirmada pela Elis.',
  };

  // Case 1: Stale store snapshot before React render (queuedLead is newer and contains newLog)
  const queuedLead: Lead = {
    ...sampleLeads[0],
    updatedAt: '2026-11-25T09:30:05.000Z',
    callCount: 2,
    status: 'Proposta Enviada',
    serviceLogs: [newLog, oldLog],
  };
  const staleStoreLead: Lead = {
    ...sampleLeads[0],
    updatedAt: '2026-11-24T10:00:00.000Z',
    callCount: 1,
    status: 'Agendados',
    serviceLogs: [oldLog],
  };
  const mergedStale = mergeLocalMutationWithLatest(queuedLead, staleStoreLead, new Set());
  assert.equal(mergedStale.status, 'Proposta Enviada');
  assert.equal(mergedStale.callCount, 2);
  assert.deepEqual(
    mergedStale.serviceLogs?.map((l) => l.id),
    ['log-new', 'log-old']
  );

  // Case 2: Store lead became newer (e.g. partner log merged while queued), keep newer fields AND both logs
  const newerStoreLead: Lead = {
    ...sampleLeads[0],
    updatedAt: '2026-11-25T09:31:00.000Z',
    callCount: 2,
    status: 'Proposta Enviada',
    notes: 'Atualizado pela Elis',
    serviceLogs: [storeExtraLog, oldLog],
  };
  const mergedNewerStore = mergeLocalMutationWithLatest(queuedLead, newerStoreLead, new Set());
  assert.equal(mergedNewerStore.notes, 'Atualizado pela Elis');
  assert.equal(mergedNewerStore.callCount, 3);
  assert.deepEqual(
    mergedNewerStore.serviceLogs?.map((l) => l.id),
    ['log-partner-sync', 'log-new', 'log-old']
  );

  // Case 3: deletedLogIds excludes intentionally deleted logs from both snapshots
  const mergedWithDelete = mergeLocalMutationWithLatest(
    queuedLead,
    newerStoreLead,
    new Set(['log-old', 'log-partner-sync'])
  );
  assert.deepEqual(
    mergedWithDelete.serviceLogs?.map((l) => l.id),
    ['log-new']
  );
});

test('diagnostic tag helpers toggle tags cleanly while preserving legacy free-text notes', () => {
  const legacy = 'SITE, GBP';
  const toggled = toggleDiagnosticTag(legacy, 'Sem Site');
  assert.equal(toggled, 'Sem Site, SITE, GBP');
  const toggledSecond = toggleDiagnosticTag(toggled, 'GBP Desatualizado');
  assert.equal(toggledSecond, 'Sem Site, GBP Desatualizado, SITE, GBP');
  const untoggled = toggleDiagnosticTag(toggledSecond, 'Sem Site');
  assert.equal(untoggled, 'GBP Desatualizado, SITE, GBP');

  const parsed = parseDiagnosticValue('Site Antigo/Ruim, Instagram parado');
  assert.deepEqual(parsed.selectedTags, ['Site Antigo/Ruim']);
  assert.equal(parsed.customText, 'Instagram parado');
  assert.equal(
    composeDiagnosticValue(['Sem Site', 'Sem GBP'], 'Sem telefone fixo'),
    'Sem Site, Sem GBP, Sem telefone fixo'
  );
});

test('buildMeetingReminderWhatsAppUrl encodes day, time, format, and meeting URL', () => {
  const url = buildMeetingReminderWhatsAppUrl({
    ...sampleLeads[0],
    phone: '(11) 99999-1234',
    nextFollowUp: '2026-11-30',
    meetingTime: '14:00',
    meetingFormat: 'Online / Meet',
    meetingUrl: 'https://meet.google.com/abc-defg-hij',
  });
  assert.ok(url);
  assert.match(url!, /^https:\/\/wa\.me\/5511999991234\?text=/);
  const decoded = decodeURIComponent(url!.split('text=')[1]);
  assert.match(decoded, /30\/11\/2026/);
  assert.match(decoded, /14:00/);
  assert.match(decoded, /Online \/ Meet/);
  assert.match(decoded, /https:\/\/meet\.google\.com\/abc-defg-hij/);
});

test('getMeetingRadarSummary orders meetings chronologically and counts pending prototypes', () => {
  const radarLeads: Lead[] = [
    {
      ...sampleLeads[0],
      id: 'm-later',
      companyName: 'Empresa Semana',
      status: 'Proposta Enviada',
      nextFollowUp: '2026-11-18',
      meetingTime: '10:00',
      prototypeStatus: 'ready',
    },
    {
      ...sampleLeads[0],
      id: 'm-today-late',
      companyName: 'Empresa Tarde',
      status: 'Proposta Enviada',
      nextFollowUp: '2026-11-13',
      meetingTime: '16:00',
      prototypeStatus: 'in_progress',
    },
    {
      ...sampleLeads[0],
      id: 'm-today-early',
      companyName: 'Empresa Manhã',
      status: 'Agendados',
      nextFollowUp: '2026-11-13',
      meetingTime: '09:00',
      prototypeStatus: 'pending',
    },
    {
      ...sampleLeads[2],
      id: 'm-won',
      status: 'Fechado (Ganho)',
      nextFollowUp: '2026-11-13',
      meetingTime: '08:00',
      prototypeStatus: 'pending',
    },
  ];

  const summary = getMeetingRadarSummary(radarLeads, refDate);
  assert.equal(summary.scheduledMeetings.length, 3);
  assert.equal(summary.nextMeeting?.lead.id, 'm-today-early');
  assert.equal(summary.pendingPrototypeCount, 2);
  assert.deepEqual(
    summary.pendingPrototypeLeads.map((l) => l.id),
    ['m-today-early', 'm-today-late']
  );
  assert.equal(summary.agendaGroups[0].bucket, 'today');
  assert.equal(summary.agendaGroups[0].items.length, 2);
  assert.equal(summary.agendaGroups[1].bucket, 'week');
});

test('mergeRemoteLeads preserves local meeting/prototype fields when remote Sheet lacks meeting columns', () => {
  const localWithMeeting: Lead = {
    ...sampleLeads[0],
    updatedAt: '2026-11-28T10:00:00.000Z',
    meetingTime: '15:00',
    meetingFormat: 'WhatsApp Vídeo',
    meetingUrl: 'https://meet.google.com/bora',
    prototypeStatus: 'ready',
    prototypeUrl: 'https://preview.bora.dev/clinica',
    prototypeChecklist: { auditedSiteGbp: true, adaptedToNiche: true, testedMobile: true },
  };
  const remoteLegacy: Lead = {
    ...normalizeLeadFromRemote({ id: sampleLeads[0].id, companyName: sampleLeads[0].companyName, updatedAt: '2026-11-28T11:00:00.000Z' }, 'Cláudio'),
  };

  const merged = mergeRemoteLeads([localWithMeeting], [remoteLegacy], true, {
    hasMeetingColumns: false,
  });
  assert.equal(merged[0].meetingTime, '15:00');
  assert.equal(merged[0].meetingFormat, 'WhatsApp Vídeo');
  assert.equal(merged[0].prototypeStatus, 'ready');
  assert.equal(merged[0].prototypeUrl, 'https://preview.bora.dev/clinica');
  assert.equal(merged[0].prototypeChecklist?.testedMobile, true);
});

test('getOwnerInitial, formatCompactLeadSubline, and getCardPrimaryStatusBadge render single primary card status', () => {
  const refDate = new Date('2026-11-28T10:00:00');

  assert.equal(getOwnerInitial('Cláudio'), 'C');
  assert.equal(getOwnerInitial('  elis'), 'E');
  assert.equal(getOwnerInitial(''), '?');

  assert.equal(
    formatCompactLeadSubline({ contactName: 'Lucas', niche: 'Advocacia' }),
    'Lucas • Advocacia'
  );
  assert.equal(
    formatCompactLeadSubline({ contactName: '', niche: 'Clínica' }),
    'Clínica'
  );

  const meetingLead: Lead = {
    ...sampleLeads[0],
    status: 'Proposta Enviada',
    nextFollowUp: '2026-11-30',
    meetingTime: '14:00',
    prototypeStatus: 'pending',
  };
  const meetingBadge = getCardPrimaryStatusBadge(meetingLead, refDate);
  assert.equal(meetingBadge?.kind, 'meeting');
  assert.equal(meetingBadge?.label, '📅 30/11 14:00');
  assert.equal(meetingBadge?.prototypeLabel, '🔴 Pendente');

  const readyMeetingBadge = getCardPrimaryStatusBadge(
    { ...meetingLead, prototypeStatus: 'ready' },
    refDate
  );
  assert.equal(readyMeetingBadge?.prototypeLabel, '🟢 Pronto');

  const overdueMeetingBadge = getCardPrimaryStatusBadge(
    { ...meetingLead, nextFollowUp: '2026-11-26', prototypeStatus: 'pending' },
    refDate
  );
  assert.equal(overdueMeetingBadge?.kind, 'overdue');
  assert.equal(overdueMeetingBadge?.label, '⚠️ 26/11 • Pendente');

  const overdueFollowUpLead: Lead = {
    ...sampleLeads[0],
    status: 'Interesse / Conversa',
    nextFollowUp: '2026-11-26',
    meetingTime: '',
    meetingUrl: '',
  };
  const overdueBadge = getCardPrimaryStatusBadge(overdueFollowUpLead, refDate);
  assert.equal(overdueBadge?.kind, 'overdue');
  assert.equal(overdueBadge?.label, '⚠️ 26/11 • Atrasado');

  const closedLead: Lead = {
    ...meetingLead,
    status: 'Fechado (Ganho)',
  };
  assert.equal(getCardPrimaryStatusBadge(closedLead, refDate), null);

  assert.equal(normalizeDiagnosticDisplay('SITE, GBP INCOMPLETO'), 'Site, GBP incompleto');
  assert.equal(normalizeDiagnosticDisplay('SEM SITE, NÃO APARECE NO GOOGLE'), 'Sem site, não aparece no Google');
  assert.equal(normalizeDiagnosticDisplay('Sem Site, GBP Desatualizado'), 'Sem Site, GBP Desatualizado');
  assert.equal(normalizeDiagnosticDisplay('@clinicavida'), '@clinicavida');
});

test('smart agenda grouping, quick filters, day badge formatting, and prototype cycling work cleanly', () => {
  const refDate = new Date('2026-11-28T10:00:00');
  const agendaLeads: Lead[] = [
    {
      ...sampleLeads[0],
      id: 'a-overdue',
      companyName: 'Atrasada Solar',
      contactName: 'Heitor',
      status: 'Proposta Enviada',
      nextFollowUp: '2026-11-26',
      meetingTime: '11:00',
      prototypeStatus: 'pending',
    },
    {
      ...sampleLeads[0],
      id: 'a-today',
      companyName: 'Hoje Clínica',
      contactName: 'Camila',
      status: 'Proposta Enviada',
      nextFollowUp: '2026-11-28',
      meetingTime: '15:00',
      prototypeStatus: 'in_progress',
    },
    {
      ...sampleLeads[0],
      id: 'a-tomorrow',
      companyName: 'Amanhã Advocacia',
      contactName: 'Lucas',
      status: 'Agendados',
      nextFollowUp: '2026-11-29',
      meetingTime: '',
      prototypeStatus: 'ready',
    },
    {
      ...sampleLeads[0],
      id: 'a-later',
      companyName: 'Dezembro Arquitetura',
      contactName: 'Paula',
      status: 'Agendados',
      nextFollowUp: '2026-12-10',
      meetingTime: '16:00',
      prototypeStatus: 'pending',
    },
  ];

  const radar = getMeetingRadarSummary(agendaLeads, refDate);
  const counts = getAgendaQuickCounts(radar.scheduledMeetings);
  assert.deepEqual(counts, {
    all: 4,
    overdue: 1,
    todayTomorrow: 2,
    missingModel: 3,
  });

  const smartGroups = buildSmartAgendaGroups(radar.scheduledMeetings);
  assert.deepEqual(
    smartGroups.map((g) => g.key),
    ['overdue', 'today', 'week', 'later']
  );

  assert.equal(
    filterAgendaItems(radar.scheduledMeetings, { quickFilter: 'today_tomorrow', search: '' }).length,
    2
  );
  assert.equal(
    filterAgendaItems(radar.scheduledMeetings, { quickFilter: 'missing_model', search: 'heitor' }).length,
    1
  );

  assert.deepEqual(formatAgendaDayBadge('2026-11-28', 'today'), { label: 'HOJE', tone: 'today' });
  assert.deepEqual(formatAgendaDayBadge('2026-11-29', 'tomorrow'), {
    label: 'AMANHÃ',
    tone: 'tomorrow',
  });
  assert.deepEqual(formatAgendaDayBadge('2026-11-30', 'week'), {
    label: 'SEG, 30 NOV',
    tone: 'default',
  });

  assert.equal(getNextPrototypeStatus('pending'), 'in_progress');
  assert.equal(getNextPrototypeStatus('in_progress'), 'ready');
  assert.equal(getNextPrototypeStatus('ready'), 'pending');

  assert.equal(
    getAgendaDiagnosticSummary({ ...sampleLeads[0], websiteOrSocial: '', websiteUrl: '', googleBusinessUrl: '' }),
    'Sem site e sem Google Perfil cadastrados'
  );
});

test('unified agenda includes meetings, nextCallDate callbacks, and non-meeting follow-ups with filters and sheet preservation', () => {
  const refDate = new Date('2026-12-04T09:00:00');
  const unifiedLeads: Lead[] = [
    {
      ...sampleLeads[0],
      id: 'u-meeting-and-call',
      companyName: 'Clínica Sorriso',
      contactName: 'Camila',
      status: 'Proposta Enviada',
      nextFollowUp: '2026-12-06',
      meetingTime: '14:00',
      prototypeStatus: 'in_progress',
      nextCallDate: '2026-12-04',
      nextCallTime: '10:30',
      nextCallNote: 'Confirmar presença na call de sexta',
    },
    {
      ...sampleLeads[0],
      id: 'u-call-only',
      companyName: 'Metalúrgica Sul',
      contactName: 'Roberto',
      status: 'Para Prospectar',
      nextFollowUp: '',
      nextCallDate: '2026-12-04',
      nextCallTime: '09:00',
      nextCallNote: 'Decisor estava em obra, ligar cedo',
    },
    {
      ...sampleLeads[0],
      id: 'u-followup-legacy',
      companyName: 'Trattoria Bella',
      contactName: 'Ricardo',
      status: 'Interesse / Conversa',
      nextFollowUp: '2026-12-03',
      nextCallDate: '',
    },
    {
      ...sampleLeads[2],
      id: 'u-closed-ignored',
      status: 'Fechado (Ganho)',
      nextCallDate: '2026-12-04',
      nextCallTime: '11:00',
    },
  ];

  const items = getUnifiedAgendaItems(unifiedLeads, refDate);
  assert.equal(items.length, 4);

  // Sorted chronologically: overdue (12-03), today 09:00, today 10:30, week 12-06 14:00
  assert.deepEqual(
    items.map((i) => i.key),
    [
      'u-followup-legacy:call_return',
      'u-call-only:call_return',
      'u-meeting-and-call:call_return',
      'u-meeting-and-call:meeting',
    ]
  );

  const counts = getUnifiedAgendaCounts(items);
  assert.deepEqual(counts, {
    all: 4,
    meetings: 1,
    callReturns: 3,
    overdue: 1,
    todayTomorrow: 2,
    missingModel: 1,
  });

  // Type filters and note search
  assert.equal(
    filterUnifiedAgendaItems(items, { typeFilter: 'meeting', quickFilter: 'all', search: '' }).length,
    1
  );
  assert.equal(
    filterUnifiedAgendaItems(items, { typeFilter: 'call_return', quickFilter: 'all', search: '' }).length,
    3
  );
  assert.equal(
    filterUnifiedAgendaItems(items, { typeFilter: 'all', quickFilter: 'missing_model', search: '' }).length,
    1
  );
  assert.equal(
    filterUnifiedAgendaItems(items, { typeFilter: 'all', quickFilter: 'all', search: 'estava em obra' }).length,
    1
  );

  const groups = buildSmartUnifiedAgendaGroups(items);
  assert.deepEqual(
    groups.map((g) => g.key),
    ['overdue', 'today', 'week']
  );

  const waUrl = buildCallReturnWhatsAppUrl(unifiedLeads[1], unifiedLeads[1].nextCallNote);
  assert.ok(waUrl);
  assert.match(decodeURIComponent(waUrl!), /Decisor estava em obra/);

  // Legacy sheet without nextCallDate preserves local nextCall fields
  const localWithCall: Lead = {
    ...unifiedLeads[1],
    updatedAt: '2026-12-04T08:00:00.000Z',
  };
  const remoteWithoutNextCall = normalizeLeadFromRemote(
    { id: 'u-call-only', companyName: 'Metalúrgica Sul', updatedAt: '2026-12-04T09:00:00.000Z' },
    'Cláudio'
  );
  const merged = mergeRemoteLeads([localWithCall], [remoteWithoutNextCall], true, {
    hasNextCallColumns: false,
  });
  assert.equal(merged[0].nextCallDate, '2026-12-04');
  assert.equal(merged[0].nextCallTime, '09:00');
  assert.equal(merged[0].nextCallNote, 'Decisor estava em obra, ligar cedo');
});

test('getLastContactInfo extracts date, time, and partner from the latest contact log', () => {
  assert.equal(getLastContactInfo({ ...sampleLeads[0], callCount: 0, serviceLogs: [] }), null);

  const leadWithOrderedLogs: Lead = {
    ...sampleLeads[0],
    owner: 'Cláudio',
    serviceLogs: [
      {
        id: 'l-newest',
        timestamp: '04/12/2026 10:35',
        author: 'Elis',
        contactType: 'WhatsApp',
        content: 'Enviado portfólio atualizado',
      },
      {
        id: 'l-older',
        timestamp: '02/12/2026 09:15',
        author: 'Cláudio',
        contactType: 'Ligação',
        content: 'Primeiro contato',
      },
    ],
  };

  const info = getLastContactInfo(leadWithOrderedLogs);
  assert.ok(info);
  assert.equal(info!.dateLabel, '04/12');
  assert.equal(info!.fullDateLabel, '04/12/2026');
  assert.equal(info!.timeLabel, '10:35');
  assert.equal(info!.author, 'Elis');
  assert.equal(info!.contactType, 'WhatsApp');
  assert.equal(info!.compactLabel, '04/12 10:35 • Elis');

  // Picks chronologically newest even if array is out of order, supports toLocaleString format and owner fallback
  const leadOutOfOrder: Lead = {
    ...sampleLeads[0],
    owner: 'Cláudio',
    serviceLogs: [
      {
        id: 'l-old',
        timestamp: '01/12/2026 08:10',
        author: 'Elis',
        contactType: 'Ligação',
        content: 'Ligação inicial',
      },
      {
        id: 'l-new-locale',
        timestamp: '04/12/2026, 14:22:59',
        author: '',
        contactType: 'Pessoal',
        content: 'Reunião presencial',
      },
    ],
  };

  const outOfOrderInfo = getLastContactInfo(leadOutOfOrder);
  assert.ok(outOfOrderInfo);
  assert.equal(outOfOrderInfo!.dateLabel, '04/12');
  assert.equal(outOfOrderInfo!.timeLabel, '14:22');
  assert.equal(outOfOrderInfo!.author, 'Cláudio');
  assert.equal(outOfOrderInfo!.compactLabel, '04/12 14:22 • Cláudio');

  // Fallback when callCount > 0 and serviceLogs is empty (legacy/remote calls in Sheets)
  const legacyCalledLead: Lead = {
    ...sampleLeads[0],
    owner: 'Cláudio',
    callCount: 3,
    updatedAt: new Date(2026, 11, 4, 15, 20, 0).toISOString(),
    notes: 'Sem site próprio.',
    serviceLogs: [],
  };
  const fallbackInfo = getLastContactInfo(legacyCalledLead);
  assert.ok(fallbackInfo);
  assert.equal(fallbackInfo!.dateLabel, '04/12');
  assert.equal(fallbackInfo!.timeLabel, '15:20');
  assert.equal(fallbackInfo!.author, 'Cláudio');
  assert.equal(fallbackInfo!.compactLabel, '04/12 15:20 • Cláudio');

  // Dated note fallback takes precedence when serviceLogs is empty
  const datedNoteLead: Lead = {
    ...legacyCalledLead,
    owner: 'Elis',
    notes: '[04/12/2026 11:05 - Cláudio] Ligou e deixou recado.\nOutras notas',
    serviceLogs: [],
  };
  const datedNoteInfo = getLastContactInfo(datedNoteLead);
  assert.ok(datedNoteInfo);
  assert.equal(datedNoteInfo!.dateLabel, '04/12');
  assert.equal(datedNoteInfo!.timeLabel, '11:05');
  assert.equal(datedNoteInfo!.author, 'Cláudio');

  // Untouched lead with callCount === 0 and no logs still returns null
  assert.equal(getLastContactInfo({ ...sampleLeads[0], callCount: 0, serviceLogs: [] }), null);
});

test('mergeRemoteLeads preserves higher remote callCount on local-newer merges and protects logs over empty remote payloads', () => {
  const localLeadNewer: Lead = {
    ...sampleLeads[0],
    updatedAt: '2026-12-04T18:10:00.000Z',
    callCount: 1,
    serviceLogs: [
      {
        id: 'log-elis-1',
        timestamp: '04/12/2026 15:00',
        author: 'Elis',
        contactType: 'WhatsApp',
        content: 'Mensagem enviada pela Elis.',
      },
    ],
  };

  const remoteClaudioCalled: Lead = {
    ...sampleLeads[0],
    updatedAt: '2026-12-04T18:05:00.000Z',
    callCount: 2,
    serviceLogs: [
      {
        id: 'log-claudio-1',
        timestamp: '04/12/2026 15:05',
        author: 'Cláudio',
        contactType: 'Ligação',
        content: 'Ligação #2 realizada',
      },
    ],
  };

  const merged = mergeRemoteLeads([localLeadNewer], [remoteClaudioCalled], true);
  assert.equal(merged[0].callCount, 2);
  assert.deepEqual(
    merged[0].serviceLogs?.map((l) => l.id),
    ['log-claudio-1', 'log-elis-1']
  );

  // Older client updates remote with empty serviceLogs while callCount >= local logs length
  const remoteEmptyLogsNewer: Lead = {
    ...sampleLeads[0],
    updatedAt: '2026-12-04T18:15:00.000Z',
    callCount: 2,
    serviceLogs: [],
  };
  const mergedProtected = mergeRemoteLeads([remoteClaudioCalled], [remoteEmptyLogsNewer], true);
  assert.equal(mergedProtected[0].serviceLogs?.length, 1);
  assert.equal(mergedProtected[0].serviceLogs?.[0].author, 'Cláudio');
});

test('normalizeCustomLinks parses arrays and JSON strings safely and mergeRemoteLeads preserves customLinks on legacy Sheets', () => {
  const fromJson = normalizeCustomLinks(
    JSON.stringify([
      { id: 'l1', label: 'TikTok', url: 'https://tiktok.com/@clinica' },
      { id: '', label: ' ', url: '' },
    ])
  );
  assert.equal(fromJson.length, 1);
  assert.equal(fromJson[0].label, 'TikTok');
  assert.equal(fromJson[0].url, 'https://tiktok.com/@clinica');
  assert.deepEqual(normalizeCustomLinks('invalid-json'), []);

  const localWithLinks: Lead = {
    ...sampleLeads[0],
    updatedAt: '2026-12-04T09:00:00.000Z',
    customLinks: [{ id: 'c-1', label: 'Linktree', url: 'https://linktr.ee/clinica' }],
  };
  const remoteWithoutColumn = normalizeLeadFromRemote(
    { id: localWithLinks.id, companyName: localWithLinks.companyName, updatedAt: '2026-12-04T10:00:00.000Z' },
    'Cláudio'
  );
  const merged = mergeRemoteLeads([localWithLinks], [remoteWithoutColumn], true, {
    hasCustomLinksColumn: false,
  });
  assert.equal(merged[0].customLinks?.length, 1);
  assert.equal(merged[0].customLinks?.[0].label, 'Linktree');
});

test('shouldUnlockMeetingAndProposal and 1-click quick contact outcomes enforce progressive sales workflow', () => {
  const coldLead: Lead = {
    ...sampleLeads[0],
    status: 'Para Prospectar',
    callCount: 0,
    nextFollowUp: '',
    meetingTime: '',
    meetingUrl: '',
    prototypeUrl: '',
    contractUrl: '',
    contractStatus: 'not_sent',
    serviceLogs: [],
  };

  assert.equal(shouldUnlockMeetingAndProposal(coldLead, false), false);
  assert.equal(
    shouldUnlockMeetingAndProposal({ ...coldLead, nextFollowUp: '2026-12-05' }, false),
    false
  );
  assert.equal(shouldUnlockMeetingAndProposal(coldLead, true), true);
  assert.equal(shouldUnlockMeetingAndProposal({ ...coldLead, status: 'Agendados' }, false), true);
  assert.equal(
    shouldUnlockMeetingAndProposal({ ...coldLead, contractStatus: 'awaiting_acceptance' }, false),
    true
  );

  const refDate = new Date(2026, 11, 4, 14, 15, 0);
  const noAnswer = buildQuickNoAnswerOutcome(coldLead, 'Ligação', 'Cláudio', refDate);
  assert.equal(noAnswer.callCount, 1);
  assert.equal(noAnswer.nextCallDate, '2026-12-06');
  assert.match(noAnswer.serviceLogs![0].content, /não atendeu/i);

  const positive = buildQuickPositiveInterestOutcome(coldLead, 'Ligação', 'Elis', refDate);
  assert.equal(positive.status, 'Agendados');
  assert.equal(positive.callCount, 1);
  assert.equal(shouldUnlockMeetingAndProposal(positive, false), true);

  const lost = buildQuickNotInterestedOutcome(
    positive,
    'WhatsApp',
    'Cláudio',
    'Já fechou com outro fornecedor',
    refDate
  );
  assert.equal(lost.status, 'Perdido');
  assert.equal(lost.nextCallDate, '');
  assert.match(lost.serviceLogs![0].content, /Já fechou com outro fornecedor/);
});

test('computeLeadInteractionStats keeps channel pills and total aligned with lead records', () => {
  const mixedLead: Lead = {
    ...sampleLeads[0],
    callCount: 99, // stale value should not break log-backed consistency
    serviceLogs: [
      { id: '1', timestamp: '04/12/2026 10:00', author: 'Cláudio', contactType: 'Ligação', content: 'A' },
      { id: '2', timestamp: '04/12/2026 11:00', author: 'Cláudio', contactType: 'WhatsApp', content: 'B' },
      { id: '3', timestamp: '04/12/2026 12:00', author: 'Elis', contactType: 'Pessoal', content: 'C' },
      { id: '4', timestamp: '04/12/2026 13:00', author: 'Elis', content: 'D' },
    ],
  };
  assert.deepEqual(computeLeadInteractionStats(mixedLead), {
    callCount: 2,
    whatsappCount: 1,
    personalCount: 1,
    total: 4,
  });

  const legacyOnly: Lead = {
    ...sampleLeads[0],
    callCount: 3,
    serviceLogs: [],
  };
  assert.deepEqual(computeLeadInteractionStats(legacyOnly), {
    callCount: 3,
    whatsappCount: 0,
    personalCount: 0,
    total: 3,
  });
});

test('formatPhoneMaskBR formats landline (10 digits) and mobile (11 digits) cleanly', () => {
  assert.equal(formatPhoneMaskBR('54999999999'), '(54) 99999-9999');
  assert.equal(formatPhoneMaskBR('5432834732'), '(54) 3283-4732');
  assert.equal(formatPhoneMaskBR('(54) 9 8116-4282'), '(54) 98116-4282');
  assert.equal(formatPhoneMaskBR('54'), '(54');
  assert.equal(formatPhoneMaskBR(''), '');
});

test('detectDigitalPresenceTarget identifies Instagram, Google Maps/Share, and Facebook URLs', () => {
  assert.equal(detectDigitalPresenceTarget('https://www.instagram.com/clinica'), 'instagramUrl');
  assert.equal(detectDigitalPresenceTarget('https://maps.app.goo.gl/abc123'), 'googleBusinessUrl');
  assert.equal(detectDigitalPresenceTarget('https://share.google/xyz'), 'googleBusinessUrl');
  assert.equal(detectDigitalPresenceTarget('https://www.google.com/maps/place/Test'), 'googleBusinessUrl');
  assert.equal(detectDigitalPresenceTarget('https://facebook.com/minhaempresa'), 'facebookUrl');
  assert.equal(detectDigitalPresenceTarget('https://minhaempresa.com.br'), null);
});

test('NEW_PROSPECT_DIAGNOSTIC_TAGS and buildNicheCatalog combine selections cleanly', () => {
  const after1 = toggleDiagnosticTag('', 'Sem Site', NEW_PROSPECT_DIAGNOSTIC_TAGS);
  const after2 = toggleDiagnosticTag(after1, 'Poucas Avaliações', NEW_PROSPECT_DIAGNOSTIC_TAGS);
  assert.equal(after2, 'Sem Site, Poucas Avaliações');

  const catalog = buildNicheCatalog(['Clínica', 'Imobiliária', 'Advocacia'], ['Odontologia']);
  assert.ok(catalog.includes('Serviços / Manutenção'));
  assert.ok(catalog.includes('Clínica / Saúde'));
  assert.ok(catalog.includes('Imobiliária'));
  assert.ok(catalog.includes('Odontologia'));
  assert.equal(catalog.filter((item) => item.toLowerCase() === 'advocacia').length, 1);
});

test('getCallReturnDueCount, getCallReturnBadge, sortLeadsByPriority, and getCardProposalContractBadge handle Kanban urgency & badges', async () => {
  const {
    getCallReturnBadge,
    getCallReturnDueCount,
    getCardProposalContractBadge,
    sortLeadsByPriority,
  } = await import('./crmLogic');

  const now = new Date('2026-12-04T16:30:00');

  const overdueYesterday: Lead = {
    ...sampleLeads[0],
    id: 'p-overdue-yday',
    status: 'Para Prospectar',
    nextFollowUp: '',
    nextCallDate: '2026-12-03',
    nextCallTime: '14:00',
    callCount: 2,
    serviceLogs: [{ id: 'l1', timestamp: '03/12/2026 10:00', author: 'Cláudio', content: 'A' }],
  };
  const overdueTodayPastHour: Lead = {
    ...sampleLeads[0],
    id: 'p-overdue-hour',
    status: 'Interesse / Conversa',
    nextFollowUp: '',
    nextCallDate: '2026-12-04',
    nextCallTime: '16:00',
    callCount: 1,
    serviceLogs: [{ id: 'l2', timestamp: '04/12/2026 09:00', author: 'Elis', content: 'B' }],
  };
  const dueTodayLater: Lead = {
    ...sampleLeads[0],
    id: 'p-today-later',
    status: 'Para Prospectar',
    nextFollowUp: '',
    nextCallDate: '2026-12-04',
    nextCallTime: '17:00',
    callCount: 1,
    serviceLogs: [{ id: 'l3', timestamp: '04/12/2026 10:00', author: 'Cláudio', content: 'C' }],
  };
  const newZeroCalls: Lead = {
    ...sampleLeads[0],
    id: 'p-new-zero',
    status: 'Para Prospectar',
    nextFollowUp: '',
    nextCallDate: '',
    callCount: 0,
    serviceLogs: [],
    updatedAt: '2026-12-04T12:00:00.000Z',
  };
  const futureCallback: Lead = {
    ...sampleLeads[0],
    id: 'p-future',
    status: 'Para Prospectar',
    nextFollowUp: '',
    nextCallDate: '2026-12-08',
    nextCallTime: '09:10',
    callCount: 1,
    serviceLogs: [{ id: 'l4', timestamp: '04/12/2026 11:00', author: 'Elis', content: 'D' }],
  };
  const closedWithDueDate: Lead = {
    ...sampleLeads[2],
    id: 'p-closed',
    status: 'Fechado (Ganho)',
    nextCallDate: '2026-12-03',
  };

  assert.equal(
    getCallReturnDueCount(
      [overdueYesterday, overdueTodayPastHour, dueTodayLater, newZeroCalls, futureCallback, closedWithDueDate],
      now
    ),
    3
  );

  assert.equal(
    filterLeads(
      [overdueYesterday, dueTodayLater, newZeroCalls, futureCallback, closedWithDueDate],
      { onlyCallReturnDue: true },
      now
    ).length,
    2
  );

  assert.deepEqual(getCallReturnBadge(overdueTodayPastHour, now), {
    urgency: 'overdue',
    isOverdue: true,
    label: '⚠️ Retorno Atrasado: 04/12 16:00',
  });
  assert.deepEqual(getCallReturnBadge(dueTodayLater, now), {
    urgency: 'today',
    isOverdue: false,
    label: '🔥 Retorno Hoje: 17:00',
  });
  assert.deepEqual(getCallReturnBadge(futureCallback, now), {
    urgency: 'future',
    isOverdue: false,
    label: '📞 Retorno: 08/12 09:10',
  });

  const sorted = sortLeadsByPriority(
    [futureCallback, newZeroCalls, dueTodayLater, overdueYesterday],
    now
  );
  assert.deepEqual(
    sorted.map((l) => l.id),
    ['p-overdue-yday', 'p-today-later', 'p-new-zero', 'p-future']
  );

  assert.equal(getCardProposalContractBadge({ status: 'Para Prospectar' }, false)?.label, undefined);
  assert.equal(getCardProposalContractBadge({ status: 'Proposta Enviada' }, false)?.label, '📄 Proposta');
  assert.equal(
    getCardProposalContractBadge({ status: 'Agendados', contractStatus: 'contract_generated' }, false)?.label,
    '✍️ Contrato Enviado'
  );
  assert.equal(
    getCardProposalContractBadge({ status: 'Para Prospectar' }, true)?.label,
    '📄 Proposta'
  );
});

test('normalizeLeadFromRemote pads H:mm times and mergeRemoteLeads preserves followUpOwner on legacy Sheets', () => {
  const normalized = normalizeLeadFromRemote(
    {
      id: 'l-time-1',
      companyName: 'Clínica Norte',
      nextCallDate: '2026-12-10',
      nextCallTime: '9:05',
      meetingTime: '8:30',
      followUpOwner: 'Elis',
      updatedAt: '2026-12-08T10:00:00.000Z',
    },
    'Cláudio'
  );
  assert.equal(normalized.nextCallTime, '09:05');
  assert.equal(normalized.meetingTime, '08:30');
  assert.equal(normalized.followUpOwner, 'Elis');

  const localAssigned: Lead = {
    ...normalized,
    followUpOwner: 'Elis',
    updatedAt: '2026-12-08T10:00:00.000Z',
  };
  const remoteWithoutCol = normalizeLeadFromRemote(
    {
      id: 'l-time-1',
      companyName: 'Clínica Norte',
      updatedAt: '2026-12-08T11:00:00.000Z',
    },
    'Cláudio'
  );
  const merged = mergeRemoteLeads([localAssigned], [remoteWithoutCol], true, {
    hasFollowUpOwnerColumn: false,
  });
  assert.equal(merged[0].followUpOwner, 'Elis');
});

test('normalizeLeadFromRemote reads history_json, historico, anotacoes, diagnostico aliases and PRD log schemas', () => {
  const doubleEncodedLogs = JSON.stringify(
    JSON.stringify([
      {
        id: 'prd-1',
        date: '2026-12-10',
        time: '09:15',
        channel: 'Presencial',
        outcome: 'Reunião realizada com sócios',
        operator: 'Cláudio',
        stageAfter: 'Proposta Enviada',
      },
      {
        id: 'prd-2',
        date: '11/12/2026',
        time: '14:40',
        channel: 'WhatsApp',
        note: 'Enviado link da proposta',
        operator: 'Elis',
        stageAfter: 'Proposta Enviada',
      },
    ])
  );

  const normalized = normalizeLeadFromRemote(
    {
      ID: 'lead-alias-1',
      companyName: 'Clínica Alpha',
      history_json: doubleEncodedLogs,
      anotacoes: 'Briefing inicial registrado pelo Cláudio',
      diagnostico: 'Sem Site, GBP Desatualizado',
      whatsappCount: '2',
      inPersonCount: 1,
      updatedAt: '2026-12-11T15:00:00.000Z',
    },
    'Elis'
  );

  assert.equal(normalized.id, 'lead-alias-1');
  assert.equal(normalized.notes, 'Briefing inicial registrado pelo Cláudio');
  assert.equal(normalized.websiteOrSocial, 'Sem Site, GBP Desatualizado');
  assert.equal(normalized.serviceLogs?.length, 2);
  // Newest first (11/12/2026 14:40 before 10/12/2026 09:15)
  assert.equal(normalized.serviceLogs?.[0].id, 'prd-2');
  assert.equal(normalized.serviceLogs?.[0].author, 'Elis');
  assert.equal(normalized.serviceLogs?.[0].timestamp, '11/12/2026 14:40');
  assert.equal(normalized.serviceLogs?.[1].id, 'prd-1');
  assert.equal(normalized.serviceLogs?.[1].author, 'Cláudio');
  assert.equal(normalized.serviceLogs?.[1].contactType, 'Pessoal');
  assert.equal(normalized.serviceLogs?.[1].timestamp, '10/12/2026 09:15');
  assert.equal(normalized.callCount, 2);
});

test('mergeServiceLogsById deduplicates by id and signature and sorts chronologically newest-first', () => {
  const merged = mergeServiceLogsById(
    [
      {
        id: 'remote-a',
        timestamp: '10/12/2026 09:00',
        author: 'Cláudio',
        contactType: 'Ligação',
        content: 'Primeiro contato realizado',
      },
      {
        id: 'remote-b',
        timestamp: '12/12/2026 16:45',
        author: 'Elis',
        contactType: 'WhatsApp',
        content: 'Cliente respondeu no WhatsApp',
      },
    ],
    [
      {
        // Different id, identical content/timestamp/author -> deduplicated
        id: 'local-dup-a',
        timestamp: '10/12/2026 09:00',
        author: 'Cláudio',
        contactType: 'Ligação',
        content: 'Primeiro contato realizado',
      },
      {
        id: 'local-c',
        timestamp: '11/12/2026 11:20',
        author: 'Cláudio',
        contactType: 'Ligação',
        content: 'Retorno agendado para sexta',
      },
    ]
  );

  assert.equal(merged.length, 3);
  assert.deepEqual(
    merged.map((l) => l.id),
    ['remote-b', 'local-c', 'remote-a']
  );
});

test('mergeRemoteLeads never lets Elis stale empty localStorage overwrite Claudio shared history, briefing, or diagnosis', () => {
  const elisEmptyStaleLocal: Lead = {
    ...sampleLeads[0],
    id: 'shared-lead-1',
    owner: 'Cláudio',
    notes: '',
    websiteOrSocial: '',
    callCount: 0,
    serviceLogs: [],
    updatedAt: '2026-12-12T12:05:00.000Z', // slight clock skew newer than remote
  };

  const claudioRemoteSheet: Lead = {
    ...sampleLeads[0],
    id: 'shared-lead-1',
    owner: 'Cláudio',
    notes: 'Decisor pediu retorno após almoço.',
    websiteOrSocial: 'Sem Site, Site Antigo/Ruim',
    callCount: 2,
    serviceLogs: [
      {
        id: 'log-c-2',
        timestamp: '12/12/2026 11:50',
        author: 'Cláudio',
        contactType: 'WhatsApp',
        targetStatus: 'Interesse / Conversa',
        content: 'Enviei portfólio no WhatsApp',
      },
      {
        id: 'log-c-1',
        timestamp: '11/12/2026 10:00',
        author: 'Cláudio',
        contactType: 'Ligação',
        targetStatus: 'Para Prospectar',
        content: 'Primeira ligação de prospecção',
      },
    ],
    updatedAt: '2026-12-12T12:00:00.000Z',
  };

  const merged = mergeRemoteLeads([elisEmptyStaleLocal], [claudioRemoteSheet], true);
  assert.equal(merged[0].notes, 'Decisor pediu retorno após almoço.');
  assert.equal(merged[0].websiteOrSocial, 'Sem Site, Site Antigo/Ruim');
  assert.equal(merged[0].callCount, 2);
  assert.deepEqual(
    merged[0].serviceLogs?.map((l) => l.id),
    ['log-c-2', 'log-c-1']
  );
});






