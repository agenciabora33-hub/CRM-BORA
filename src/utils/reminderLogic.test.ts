import test from 'node:test';
import assert from 'node:assert/strict';
import { Lead } from '../types/crm';
import {
  buildReminderConcludeUpdate,
  buildReminderSnoozeUpdate,
  computeSnoozeTarget,
  getDueNowReminders,
  getOverdueReminders,
} from './reminderLogic';
import { createSeedLeads } from '../data/seedLeads';

const sampleLeads = createSeedLeads();

test('getOverdueReminders identifies past-date and same-day past-time commitments filtered by assigned partner', () => {
  const now = new Date('2026-12-08T14:30:00');
  const leads: Lead[] = [
    {
      ...sampleLeads[0],
      id: 'ov-yesterday-claudio',
      companyName: 'Empresa Ontem Cláudio',
      status: 'Para Prospectar',
      owner: 'Cláudio',
      followUpOwner: 'Cláudio',
      nextFollowUp: '',
      nextCallDate: '2026-12-07',
      nextCallTime: '10:30',
      nextCallNote: 'Retornar orçamento',
    },
    {
      ...sampleLeads[0],
      id: 'ov-today-elis',
      companyName: 'Clínica Hoje Elis',
      status: 'Interesse / Conversa',
      owner: 'Cláudio',
      followUpOwner: 'Elis',
      nextFollowUp: '',
      nextCallDate: '2026-12-08',
      nextCallTime: '14:15',
      nextCallNote: 'Ligar para Dra. Ana',
    },
    {
      ...sampleLeads[0],
      id: 'future-today-elis',
      companyName: 'Loja Mais Tarde Elis',
      status: 'Para Prospectar',
      owner: 'Elis',
      followUpOwner: 'Elis',
      nextFollowUp: '',
      nextCallDate: '2026-12-08',
      nextCallTime: '16:15',
    },
    {
      ...sampleLeads[2],
      id: 'closed-ignored',
      status: 'Fechado (Ganho)',
      nextCallDate: '2026-12-07',
      nextCallTime: '09:00',
    },
  ];

  const allOverdue = getOverdueReminders(leads, now, 'all');
  assert.deepEqual(
    allOverdue.map((i) => i.lead.id),
    ['ov-yesterday-claudio', 'ov-today-elis']
  );

  const elisOverdue = getOverdueReminders(leads, now, 'Elis');
  assert.deepEqual(
    elisOverdue.map((i) => i.lead.id),
    ['ov-today-elis']
  );
  assert.equal(elisOverdue[0].assignedPartner, 'Elis');
});

test('getDueNowReminders matches exact minute HH:mm once and prevents duplicate alerts via signature', () => {
  const now = new Date('2026-12-08T10:30:20');
  const leads: Lead[] = [
    {
      ...sampleLeads[0],
      id: 'due-now-call',
      companyName: 'Construtora Pontual',
      status: 'Para Prospectar',
      owner: 'Cláudio',
      followUpOwner: 'Elis',
      nextFollowUp: '',
      nextCallDate: '2026-12-08',
      nextCallTime: '10:30',
      nextCallNote: 'Horário combinado 10:30',
    },
    {
      ...sampleLeads[0],
      id: 'later-call',
      companyName: 'Padaria Tarde',
      status: 'Para Prospectar',
      owner: 'Cláudio',
      nextFollowUp: '',
      nextCallDate: '2026-12-08',
      nextCallTime: '15:45',
    },
  ];

  const due = getDueNowReminders(leads, now, new Set());
  assert.equal(due.length, 1);
  assert.equal(due[0].lead.id, 'due-now-call');
  assert.equal(due[0].assignedPartner, 'Elis');

  const deduplicated = getDueNowReminders(leads, now, new Set([due[0].signature]));
  assert.equal(deduplicated.length, 0);
});

test('computeSnoozeTarget and snooze/conclude builders update lead schedule and service logs cleanly', () => {
  const now = new Date('2026-12-08T23:50:00');
  assert.deepEqual(computeSnoozeTarget(now, 15), {
    dateStr: '2026-12-09',
    timeStr: '00:05',
  });

  const morning = new Date('2026-12-08T10:15:00');
  const lead: Lead = {
    ...sampleLeads[0],
    id: 'snooze-lead',
    status: 'Para Prospectar',
    owner: 'Cláudio',
    followUpOwner: 'Elis',
    nextFollowUp: '',
    nextCallDate: '2026-12-08',
    nextCallTime: '10:15',
    nextCallNote: 'Confirmar proposta',
    serviceLogs: [],
  };

  const [item] = getDueNowReminders([lead], morning);
  assert.ok(item);

  const snoozed = buildReminderSnoozeUpdate(item, 60, 'Elis', morning);
  assert.equal(snoozed.updatedLead.nextCallDate, '2026-12-08');
  assert.equal(snoozed.updatedLead.nextCallTime, '11:15');
  assert.equal(snoozed.updatedLead.followUpOwner, 'Elis');
  assert.equal(snoozed.updatedLead.serviceLogs?.[0].author, 'Elis');

  const concluded = buildReminderConcludeUpdate(item, 'Elis', morning);
  assert.equal(concluded.updatedLead.nextCallDate, '');
  assert.equal(concluded.updatedLead.nextCallTime, '');
  assert.equal(concluded.updatedLead.followUpOwner, '');
  assert.equal(concluded.updatedLead.serviceLogs?.[0].author, 'Elis');
});
