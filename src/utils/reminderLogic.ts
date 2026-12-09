import { Lead, LeadStatus, ServiceLog } from '../types/crm';
import {
  formatCurrentTimestampBR,
  formatDateBR,
  generateUuid,
  getEffectiveFollowUpOwner,
  getTodayIsoDate,
  isScheduledMeetingLead,
} from './crmLogic';

export interface ReminderItem {
  key: string;
  signature: string;
  entryType: 'meeting' | 'call_return';
  sourceField: 'nextFollowUp' | 'nextCallDate';
  lead: Lead;
  assignedPartner: string;
  dateStr: string;
  timeStr: string;
  reasonText: string;
  isOverdue: boolean;
}

function normalizeTimeHHmm(raw?: string): string {
  const trimmed = (raw || '').trim();
  const match = trimmed.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return '';
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

function getNowHHmm(referenceDate: Date): string {
  return `${String(referenceDate.getHours()).padStart(2, '0')}:${String(
    referenceDate.getMinutes()
  ).padStart(2, '0')}`;
}

export function getScheduledCommitments(
  leads: Lead[],
  referenceDate: Date = new Date()
): ReminderItem[] {
  const todayStr = getTodayIsoDate(referenceDate);
  const nowHHmm = getNowHHmm(referenceDate);
  const items: ReminderItem[] = [];

  for (const lead of leads) {
    if (lead.status === 'Fechado (Ganho)' || lead.status === 'Perdido') {
      continue;
    }

    const assignedPartner = getEffectiveFollowUpOwner(lead);
    const isMeeting = isScheduledMeetingLead(lead);

    if (isMeeting) {
      const dateStr = lead.nextFollowUp.slice(0, 10);
      const timeStr = normalizeTimeHHmm(lead.meetingTime);
      const isOverdue =
        dateStr < todayStr || (dateStr === todayStr && Boolean(timeStr) && timeStr < nowHHmm);

      items.push({
        key: `${lead.id}:meeting`,
        signature: `${lead.id}:meeting:${dateStr}:${timeStr || 'notime'}`,
        entryType: 'meeting',
        sourceField: 'nextFollowUp',
        lead,
        assignedPartner,
        dateStr,
        timeStr,
        reasonText: `Reunião (${lead.meetingFormat || 'Online / Meet'})`,
        isOverdue,
      });
    }

    const hasNextCallDate = Boolean(
      lead.nextCallDate && /^\d{4}-\d{2}-\d{2}/.test(lead.nextCallDate)
    );
    const hasFollowUpDate = Boolean(
      lead.nextFollowUp && /^\d{4}-\d{2}-\d{2}/.test(lead.nextFollowUp)
    );

    if (hasNextCallDate) {
      const dateStr = lead.nextCallDate!.slice(0, 10);
      const timeStr = normalizeTimeHHmm(lead.nextCallTime);
      const isOverdue =
        dateStr < todayStr || (dateStr === todayStr && Boolean(timeStr) && timeStr < nowHHmm);

      items.push({
        key: `${lead.id}:call_return`,
        signature: `${lead.id}:call_return:${dateStr}:${timeStr || 'notime'}`,
        entryType: 'call_return',
        sourceField: 'nextCallDate',
        lead,
        assignedPartner,
        dateStr,
        timeStr,
        reasonText: lead.nextCallNote?.trim() || 'Retorno / Ligação agendada',
        isOverdue,
      });
    } else if (!isMeeting && hasFollowUpDate) {
      const dateStr = lead.nextFollowUp.slice(0, 10);
      const timeStr = normalizeTimeHHmm(lead.nextCallTime);
      const isOverdue =
        dateStr < todayStr || (dateStr === todayStr && Boolean(timeStr) && timeStr < nowHHmm);

      items.push({
        key: `${lead.id}:call_return`,
        signature: `${lead.id}:call_return:${dateStr}:${timeStr || 'notime'}`,
        entryType: 'call_return',
        sourceField: 'nextFollowUp',
        lead,
        assignedPartner,
        dateStr,
        timeStr,
        reasonText: lead.nextCallNote?.trim() || 'Retorno / Follow-up agendado',
        isOverdue,
      });
    }
  }

  return items.sort((a, b) => {
    if (a.dateStr !== b.dateStr) return a.dateStr.localeCompare(b.dateStr);
    const ta = a.timeStr || '23:59';
    const tb = b.timeStr || '23:59';
    if (ta !== tb) return ta.localeCompare(tb);
    return a.lead.companyName.localeCompare(b.lead.companyName);
  });
}

export function getOverdueReminders(
  leads: Lead[],
  referenceDate: Date = new Date(),
  partnerFilter: string = 'all'
): ReminderItem[] {
  const all = getScheduledCommitments(leads, referenceDate).filter((item) => item.isOverdue);
  if (!partnerFilter || partnerFilter === 'all') {
    return all;
  }
  return all.filter((item) => item.assignedPartner === partnerFilter);
}

export function getDueNowReminders(
  leads: Lead[],
  referenceDate: Date = new Date(),
  notifiedSignatures: ReadonlySet<string> = new Set()
): ReminderItem[] {
  const todayStr = getTodayIsoDate(referenceDate);
  const nowMinutes = referenceDate.getHours() * 60 + referenceDate.getMinutes();

  return getScheduledCommitments(leads, referenceDate).filter((item) => {
    if (item.dateStr !== todayStr || !item.timeStr) return false;
    if (notifiedSignatures.has(item.signature)) return false;

    const [hh, mm] = item.timeStr.split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return false;

    const scheduledMinutes = hh * 60 + mm;
    const diff = nowMinutes - scheduledMinutes;
    return diff >= 0 && diff <= 1;
  });
}

export function computeSnoozeTarget(
  referenceDate: Date,
  minutesToAdd: number
): { dateStr: string; timeStr: string } {
  const next = new Date(referenceDate.getTime() + minutesToAdd * 60_000);
  return {
    dateStr: getTodayIsoDate(next),
    timeStr: getNowHHmm(next),
  };
}

export function buildReminderSnoozeUpdate(
  item: ReminderItem,
  minutesToAdd: number,
  activeUser: string,
  referenceDate: Date = new Date()
): { updatedLead: Lead; toastMessage: string } {
  const { dateStr, timeStr } = computeSnoozeTarget(referenceDate, minutesToAdd);
  const labelDuration = minutesToAdd >= 60 ? `+${Math.round(minutesToAdd / 60)}h` : `+${minutesToAdd} min`;
  const shortDate = formatDateBR(dateStr).slice(0, 5);

  if (item.entryType === 'meeting') {
    const newLog: ServiceLog = {
      id: generateUuid(),
      timestamp: formatCurrentTimestampBR(referenceDate),
      author: activeUser || item.assignedPartner,
      contactType: 'Pessoal',
      targetStatus: item.lead.status,
      scheduledBadge: `⏰ Reunião adiada (${labelDuration}) para ${shortDate} ${timeStr}`,
      content: `⏰ Lembrete de reunião adiado (${labelDuration}) para ${formatDateBR(dateStr)} às ${timeStr}.`,
    };

    return {
      updatedLead: {
        ...item.lead,
        nextFollowUp: dateStr,
        meetingTime: timeStr,
        followUpOwner: item.lead.followUpOwner || item.assignedPartner,
        serviceLogs: [newLog, ...(item.lead.serviceLogs || [])],
      },
      toastMessage: `Reunião com ${item.lead.companyName} adiada para ${shortDate} às ${timeStr}.`,
    };
  }

  const newLog: ServiceLog = {
    id: generateUuid(),
    timestamp: formatCurrentTimestampBR(referenceDate),
    author: activeUser || item.assignedPartner,
    contactType: 'Ligação',
    targetStatus: item.lead.status,
    scheduledBadge: `⏰ Retorno adiado (${labelDuration}) para ${shortDate} ${timeStr}`,
    content: `⏰ Retorno adiado (${labelDuration}) para ${formatDateBR(dateStr)} às ${timeStr}.`,
  };

  return {
    updatedLead: {
      ...item.lead,
      nextCallDate: dateStr,
      nextCallTime: timeStr,
      followUpOwner: item.lead.followUpOwner || item.assignedPartner,
      ...(item.sourceField === 'nextFollowUp' ? { nextFollowUp: dateStr } : {}),
      serviceLogs: [newLog, ...(item.lead.serviceLogs || [])],
    },
    toastMessage: `Retorno de ${item.lead.companyName} adiado para ${shortDate} às ${timeStr}.`,
  };
}

export function buildReminderConcludeUpdate(
  item: ReminderItem,
  activeUser: string,
  referenceDate: Date = new Date()
): { updatedLead: Lead; toastMessage: string } {
  if (item.entryType === 'meeting') {
    const nextStatus: LeadStatus = 'Proposta Enviada';
    const newLog: ServiceLog = {
      id: generateUuid(),
      timestamp: formatCurrentTimestampBR(referenceDate),
      author: activeUser || item.assignedPartner,
      contactType: 'Pessoal',
      targetStatus: nextStatus,
      content: 'Reunião concluída via alerta de agenda.',
    };
    return {
      updatedLead: {
        ...item.lead,
        status: nextStatus,
        nextFollowUp: '',
        meetingTime: '',
        serviceLogs: [newLog, ...(item.lead.serviceLogs || [])],
      },
      toastMessage: `Reunião com ${item.lead.companyName} concluída!`,
    };
  }

  const noteSuffix = item.lead.nextCallNote?.trim() ? ` (${item.lead.nextCallNote.trim()})` : '';
  const newLog: ServiceLog = {
    id: generateUuid(),
    timestamp: formatCurrentTimestampBR(referenceDate),
    author: activeUser || item.assignedPartner,
    contactType: 'Ligação',
    targetStatus: item.lead.status,
    content: `📞 Retorno concluído via alerta de horário${noteSuffix}.`,
  };
  const shouldClearFollowUp =
    item.sourceField === 'nextFollowUp' || !isScheduledMeetingLead(item.lead);

  return {
    updatedLead: {
      ...item.lead,
      nextCallDate: '',
      nextCallTime: '',
      nextCallNote: '',
      followUpOwner: '',
      ...(shouldClearFollowUp ? { nextFollowUp: '' } : {}),
      serviceLogs: [newLog, ...(item.lead.serviceLogs || [])],
    },
    toastMessage: `Retorno de ${item.lead.companyName} concluído!`,
  };
}
