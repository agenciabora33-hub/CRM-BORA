import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageCircle,
  Phone,
  X,
} from 'lucide-react';
import { Lead } from '../types/crm';
import { playReminderChime } from '../utils/audioAlert';
import { buildWhatsAppUrl, formatDateBR } from '../utils/crmLogic';
import {
  buildReminderConcludeUpdate,
  buildReminderSnoozeUpdate,
  getDueNowReminders,
  getOverdueReminders,
  ReminderItem,
} from '../utils/reminderLogic';

interface ReminderAlertManagerProps {
  leads: Lead[];
  teamMembers: [string, string];
  activeUser: string;
  partnerConfirmed: boolean;
  isSoundMuted: boolean;
  onOpenLead: (lead: Lead) => void;
  onUpdateLead: (updated: Lead, toastLabel?: string) => void;
}

const NOTIFIED_STORAGE_KEY = 'bora_crm_notified_reminders_v1';
const CHECK_INTERVAL_MS = 15000;

function loadNotifiedSignatures(): Set<string> {
  try {
    const raw = sessionStorage.getItem(NOTIFIED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((item): item is string => typeof item === 'string'));
    }
  } catch {
    // ignore storage errors
  }
  return new Set();
}

function saveNotifiedSignatures(signatures: ReadonlySet<string>): void {
  try {
    sessionStorage.setItem(NOTIFIED_STORAGE_KEY, JSON.stringify(Array.from(signatures).slice(-120)));
  } catch {
    // ignore storage errors
  }
}

export function ReminderAlertManager({
  leads,
  teamMembers,
  activeUser,
  partnerConfirmed,
  isSoundMuted,
  onOpenLead,
  onUpdateLead,
}: ReminderAlertManagerProps) {
  // Keep all hooks unconditional at the top
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const [isStartupOpen, setIsStartupOpen] = useState(false);
  const [startupPartnerFilter, setStartupPartnerFilter] = useState<string>('all');
  const [liveReminders, setLiveReminders] = useState<ReminderItem[]>([]);

  const startupEvaluatedRef = useRef(false);
  const startupDismissedRef = useRef(false);
  const notifiedSignaturesRef = useRef<Set<string>>(loadNotifiedSignatures());

  // 1. Startup Overdue Modal check once partnerConfirmed is active
  useEffect(() => {
    if (!partnerConfirmed || startupDismissedRef.current || startupEvaluatedRef.current) return;

    const now = new Date();
    const allOverdue = getOverdueReminders(leads, now, 'all');
    if (allOverdue.length === 0) return;

    startupEvaluatedRef.current = true;
    const activePartnerOverdue = getOverdueReminders(leads, now, activeUser);
    setStartupPartnerFilter(activePartnerOverdue.length > 0 ? activeUser : 'all');
    setIsStartupOpen(true);
  }, [activeUser, leads, partnerConfirmed]);

  // Auto-close startup modal if all overdue items are resolved while open
  useEffect(() => {
    if (!isStartupOpen) return;
    const remaining = getOverdueReminders(leads, nowTick, 'all');
    if (remaining.length === 0) {
      startupDismissedRef.current = true;
      setIsStartupOpen(false);
    }
  }, [isStartupOpen, leads, nowTick]);

  // 2. Real-time 15s polling for exact-time reminders (plus immediate evaluation on lead changes)
  useEffect(() => {
    if (!partnerConfirmed) return;

    const evaluateNow = () => {
      const current = new Date();
      setNowTick(current);

      const dueNow = getDueNowReminders(leads, current, notifiedSignaturesRef.current);
      if (dueNow.length > 0) {
        for (const item of dueNow) {
          notifiedSignaturesRef.current.add(item.signature);
        }
        saveNotifiedSignatures(notifiedSignaturesRef.current);

        setLiveReminders((prev) => {
          const existingKeys = new Set(prev.map((r) => r.signature));
          const additions = dueNow.filter((item) => !existingKeys.has(item.signature));
          return additions.length > 0 ? [...additions, ...prev] : prev;
        });

        if (!isSoundMuted) {
          playReminderChime(false);
        }
      }

      // Keep liveReminders synced with latest lead data and remove concluded/rescheduled items
      setLiveReminders((prev) => {
        if (prev.length === 0) return prev;
        const leadMap = new Map(leads.map((l) => [l.id, l]));
        return prev
          .map((item) => {
            const latest = leadMap.get(item.lead.id);
            if (!latest) return null;
            if (latest.status === 'Fechado (Ganho)' || latest.status === 'Perdido') return null;
            if (item.entryType === 'meeting') {
              if (!latest.nextFollowUp || latest.nextFollowUp.slice(0, 10) !== item.dateStr) {
                return null;
              }
              if ((latest.meetingTime || '').trim().slice(0, 5) !== item.timeStr) {
                return null;
              }
            } else {
              const sourceDate =
                item.sourceField === 'nextCallDate' ? latest.nextCallDate : latest.nextFollowUp;
              if (!sourceDate || sourceDate.slice(0, 10) !== item.dateStr) {
                return null;
              }
              if ((latest.nextCallTime || '').trim().slice(0, 5) !== item.timeStr) {
                return null;
              }
            }
            return { ...item, lead: latest };
          })
          .filter((item): item is ReminderItem => item !== null);
      });
    };

    evaluateNow();
    const intervalId = window.setInterval(evaluateNow, CHECK_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [isSoundMuted, leads, partnerConfirmed]);

  const partnerFilterOptions = useMemo(
    () => Array.from(new Set([...teamMembers, activeUser].filter(Boolean))),
    [activeUser, teamMembers]
  );

  const overdueItems = useMemo(
    () => getOverdueReminders(leads, nowTick, startupPartnerFilter),
    [leads, nowTick, startupPartnerFilter]
  );

  const totalOverdueCount = useMemo(
    () => getOverdueReminders(leads, nowTick, 'all').length,
    [leads, nowTick]
  );

  const handleDismissStartup = () => {
    startupDismissedRef.current = true;
    setIsStartupOpen(false);
  };

  const handleSnoozeItem = (item: ReminderItem, minutes: number) => {
    const { updatedLead, toastMessage } = buildReminderSnoozeUpdate(
      item,
      minutes,
      activeUser,
      new Date()
    );
    onUpdateLead(updatedLead, toastMessage);
    setLiveReminders((prev) => prev.filter((r) => r.signature !== item.signature));
  };

  const handleConcludeItem = (item: ReminderItem) => {
    const { updatedLead, toastMessage } = buildReminderConcludeUpdate(
      item,
      activeUser,
      new Date()
    );
    onUpdateLead(updatedLead, toastMessage);
    setLiveReminders((prev) => prev.filter((r) => r.signature !== item.signature));
  };

  return (
    <>
      {/* Modal de Pendências Atrasadas ao Abrir o CRM */}
      {isStartupOpen && totalOverdueCount > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="startup-overdue-title"
          data-testid="overdue-startup-modal"
          className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-950/60 dark:bg-black/80 backdrop-blur-sm p-3 sm:p-4"
        >
          <div className="w-full max-w-2xl max-h-[90vh] rounded-2xl border border-red-300 dark:border-red-500/50 bg-white dark:bg-[#15151B] shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-white transition-colors duration-200">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="h-9 w-9 rounded-lg bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/45 flex items-center justify-center shrink-0">
                  <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="startup-overdue-title"
                    className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-tight"
                  >
                    Compromissos Atrasados ({totalOverdueCount})
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-[#E4E4E7] mt-0.5">
                    Ligações e reuniões vencidas aguardando ação imediata.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDismissStartup}
                aria-label="Fechar alerta de atrasos"
                className="p-1.5 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] text-slate-600 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Partner Filter Pills */}
            <div className="px-5 py-2.5 border-b border-slate-200 dark:border-[#2E2E38] bg-slate-100/70 dark:bg-[#101016] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-[#E4E4E7]">Filtrar por sócio:</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="startup-overdue-filter-all"
                  onClick={() => setStartupPartnerFilter('all')}
                  className={`px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
                    startupPartnerFilter === 'all'
                      ? 'bg-[#F97316] border-[#F97316] text-white'
                      : 'bg-white dark:bg-[#0D0D12] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Todos ({totalOverdueCount})
                </button>
                {partnerFilterOptions.map((member) => {
                  const count = getOverdueReminders(leads, nowTick, member).length;
                  const active = startupPartnerFilter === member;
                  return (
                    <button
                      key={member}
                      type="button"
                      data-testid={`startup-overdue-filter-${member}`}
                      onClick={() => setStartupPartnerFilter(member)}
                      className={`px-2.5 py-1 rounded-md border text-xs font-semibold cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#F97316] border-[#F97316] text-white'
                          : 'bg-white dark:bg-[#0D0D12] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {member} ({count})
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Overdue List */}
            <div className="flex-1 overflow-y-auto modal-scroll p-4 sm:p-5 flex flex-col gap-3">
              {overdueItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] p-6 text-center text-xs text-slate-600 dark:text-[#E4E4E7]">
                  Nenhum compromisso atrasado para <strong className="text-slate-900 dark:text-white">{startupPartnerFilter}</strong>. Selecione{' '}
                  <strong className="text-slate-900 dark:text-white">Todos</strong> para ver os demais.
                </div>
              ) : (
                overdueItems.map((item) => {
                  const whatsappUrl = buildWhatsAppUrl(item.lead.phone);
                  return (
                    <div
                      key={item.key}
                      data-testid={`overdue-startup-item-${item.lead.id}`}
                      className="rounded-xl border border-red-200 dark:border-red-500/40 bg-red-50/40 dark:bg-[#0D0D12] p-3.5 flex flex-col gap-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                              {item.lead.companyName}
                            </span>
                            <span className="rounded border border-red-200 dark:border-red-500/40 bg-red-100 dark:bg-red-950/60 px-1.5 py-0.5 text-[10px] font-bold text-red-700 dark:text-red-200">
                              {item.entryType === 'meeting' ? 'Reunião' : 'Retorno'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-[#E4E4E7] mt-0.5">
                            Decisor: <strong className="text-slate-900 dark:text-white">{item.lead.contactName || 'Não informado'}</strong>
                            {item.lead.phone ? (
                              <>
                                {' '}·{' '}
                                <span className="font-mono tabular-nums text-orange-700 dark:text-orange-300 font-semibold">
                                  {item.lead.phone}
                                </span>
                              </>
                            ) : null}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono tabular-nums text-xs font-bold text-red-700 dark:text-red-300">
                            {formatDateBR(item.dateStr)}
                            {item.timeStr ? ` às ${item.timeStr}` : ''}
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-[#E4E4E7]">
                            Resp.: <strong className="text-slate-900 dark:text-white">{item.assignedPartner}</strong>
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-slate-700 dark:text-[#E4E4E7] bg-white dark:bg-[#15151B] border border-slate-200 dark:border-[#2E2E38] rounded-lg px-2.5 py-1.5">
                        {item.reasonText}
                      </p>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            handleDismissStartup();
                            onOpenLead(item.lead);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] px-3 py-1.5 text-xs font-bold text-white cursor-pointer transition-colors"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span>Ligar / Abrir Dossiê</span>
                        </button>

                        {whatsappUrl && (
                          <a
                            href={whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white transition-colors"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        )}

                        <button
                          type="button"
                          data-testid={`startup-snooze-1h-${item.lead.id}`}
                          onClick={() => handleSnoozeItem(item, 60)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] hover:border-sky-500 dark:hover:border-sky-400 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-white cursor-pointer transition-colors"
                        >
                          <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                          <span>Adiar +1h</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-slate-200 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] flex items-center justify-end">
              <button
                type="button"
                data-testid="dismiss-startup-overdue-btn"
                onClick={handleDismissStartup}
                className="rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] hover:border-slate-400 dark:hover:border-zinc-400 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-white cursor-pointer transition-colors"
              >
                Dispensar por agora
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PopUp Flutuante em Tempo Real (Horário Exato) */}
      {!(isStartupOpen && totalOverdueCount > 0) && liveReminders.length > 0 && (
        <div
          role="alertdialog"
          aria-live="assertive"
          data-testid="live-reminder-popup"
          className="fixed bottom-4 right-4 z-[70] w-[calc(100vw-2rem)] max-w-md flex flex-col gap-3"
        >
          {liveReminders.map((item) => {
            const whatsappUrl = buildWhatsAppUrl(item.lead.phone);
            return (
              <div
                key={item.signature}
                data-testid={`live-reminder-card-${item.lead.id}`}
                className="rounded-2xl border-2 border-[#F97316] bg-white dark:bg-[#15151B] shadow-2xl shadow-slate-900/20 dark:shadow-orange-950/50 p-4 flex flex-col gap-3 text-slate-900 dark:text-white transition-colors duration-200"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-8 w-8 rounded-lg bg-[#F97316]/15 dark:bg-[#F97316]/20 border border-[#F97316] flex items-center justify-center shrink-0 animate-pulse">
                      <BellRing className="h-4 w-4 text-[#F97316]" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                        ⏰ HORA DE LIGAR / REUNIÃO AGORA
                      </div>
                      <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                        {item.lead.companyName}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Fechar alerta de ${item.lead.companyName}`}
                    onClick={() =>
                      setLiveReminders((prev) =>
                        prev.filter((r) => r.signature !== item.signature)
                      )
                    }
                    className="p-1 rounded-md text-slate-500 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#0D0D12] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] p-2.5 flex flex-col gap-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-600 dark:text-[#E4E4E7]">
                      Decisor: <strong className="text-slate-900 dark:text-white">{item.lead.contactName || 'Não informado'}</strong>
                    </span>
                    <span className="font-mono tabular-nums font-bold text-orange-600 dark:text-orange-300 shrink-0">
                      {item.timeStr}
                    </span>
                  </div>
                  {item.lead.phone && (
                    <div className="font-mono tabular-nums text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      Tel: {item.lead.phone}
                    </div>
                  )}
                  <div className="text-slate-600 dark:text-[#E4E4E7]">
                    Motivo: <span className="text-slate-900 dark:text-white">{item.reasonText}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-[#E4E4E7]">
                    Responsável: <strong className="text-slate-900 dark:text-white">{item.assignedPartner}</strong>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid={`live-reminder-open-${item.lead.id}`}
                    onClick={() => {
                      setLiveReminders((prev) =>
                        prev.filter((r) => r.signature !== item.signature)
                      );
                      onOpenLead(item.lead);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] px-3 py-2 text-xs font-bold text-white cursor-pointer transition-colors"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Abrir Lead Agora</span>
                  </button>

                  {whatsappUrl ? (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-bold text-white transition-colors"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#2E2E38] bg-slate-100 dark:bg-[#0D0D12] px-3 py-2 text-xs font-medium text-slate-400 dark:text-zinc-400 opacity-55 cursor-not-allowed"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Sem telefone</span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid={`live-reminder-snooze-15m-${item.lead.id}`}
                    onClick={() => handleSnoozeItem(item, 15)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] hover:border-sky-500 dark:hover:border-sky-400 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white cursor-pointer transition-colors"
                  >
                    <Clock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Adiar 15 min</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`live-reminder-conclude-${item.lead.id}`}
                    onClick={() => handleConcludeItem(item)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-500/45 bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/35 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-white cursor-pointer transition-colors"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Concluir</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
