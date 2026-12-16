import { useState } from 'react';
import { Check, Clock, Copy, MessageCircle, Phone } from 'lucide-react';
import { Lead } from '../types/crm';
import {
  buildWhatsAppUrl,
  formatCompactLeadSubline,
  formatCurrencyBRL,
  getCallReturnBadge,
  getCardPrimaryStatusBadge,
  getCardProposalContractBadge,
  getLastContactInfo,
  getOwnerInitial,
  normalizeDiagnosticDisplay,
} from '../utils/crmLogic';

interface KanbanCardProps {
  lead: Lead;
  hasSavedQuote?: boolean;
  onSelect: (lead: Lead) => void;
  onIncrementCall: (leadId: string) => void;
  onQuickNoAnswerPlus2d: (leadId: string) => void;
  onCopyPhone?: (phone: string, companyName: string) => void;
  onDragStart: (e: React.DragEvent<HTMLElement>, leadId: string) => void;
}

export function KanbanCard({
  lead,
  hasSavedQuote = false,
  onSelect,
  onIncrementCall,
  onQuickNoAnswerPlus2d,
  onCopyPhone,
  onDragStart,
}: KanbanCardProps) {
  const [copiedPhone, setCopiedPhone] = useState(false);

  const primaryBadge = getCardPrimaryStatusBadge(lead);
  const callReturnBadge = getCallReturnBadge(lead);
  const proposalBadge = getCardProposalContractBadge(lead, hasSavedQuote);
  const lastContact = getLastContactInfo(lead);
  const whatsappUrl = buildWhatsAppUrl(lead.phone);
  const ownerInitial = getOwnerInitial(lead.owner);
  const subline = formatCompactLeadSubline(lead);
  const diagnosticLine = normalizeDiagnosticDisplay(lead.websiteOrSocial || '');
  const hasEstimatedValue = Number(lead.estimatedValue) > 0;
  const hasPhone = Boolean(lead.phone?.trim());

  const isOverdueCard =
    primaryBadge?.kind === 'overdue' || callReturnBadge?.urgency === 'overdue';
  const isTodayCard =
    !isOverdueCard && (primaryBadge?.kind === 'today' || callReturnBadge?.urgency === 'today');

  const cardBorderClass = isOverdueCard
    ? 'border-red-300 dark:border-red-500/45 border-l-[3px] border-l-red-500'
    : isTodayCard
      ? 'border-orange-300 dark:border-orange-500/45 border-l-[3px] border-l-[#F97316]'
      : 'border-slate-200 dark:border-zinc-700/60';

  const handleCopyPhone = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const phone = lead.phone.trim();
    if (!phone) return;
    try {
      void navigator.clipboard?.writeText(phone);
    } catch {
      // Fallback ignored in restricted contexts
    }
    setCopiedPhone(true);
    onCopyPhone?.(phone, lead.companyName);
    window.setTimeout(() => setCopiedPhone(false), 1600);
  };

  return (
    <article
      draggable
      onDragStart={(e) => onDragStart(e, lead.id)}
      data-testid={`kanban-card-${lead.id}`}
      className={`relative group rounded-xl bg-white dark:bg-[#1A1A22] border ${cardBorderClass} shadow-sm hover:bg-slate-50/90 dark:hover:bg-[#22222C] hover:border-orange-400 dark:hover:border-orange-500/50 focus-within:border-orange-500/60 p-3 transition-colors duration-150 cursor-grab active:cursor-grabbing flex flex-col gap-1.5 min-w-0`}
    >
      {/* Linha 1: Título da Empresa + Avatar Sócio (w-5 h-5) */}
      <div className="flex items-start justify-between gap-2 min-w-0">
        <button
          type="button"
          onClick={() => onSelect(lead)}
          aria-label={`Abrir detalhes de ${lead.companyName}`}
          className="text-left font-display text-[14px] font-bold text-slate-900 dark:text-[#FFFFFF] leading-snug line-clamp-2 break-words cursor-pointer focus:outline-none after:absolute after:inset-0 after:rounded-xl after:content-[''] min-w-0"
        >
          {lead.companyName}
        </button>

        <span
          title={`Responsável: ${lead.owner || 'Não definido'}`}
          aria-label={`Responsável: ${lead.owner || 'Não definido'}`}
          className="h-5 w-5 rounded-full bg-slate-100 dark:bg-zinc-800 border border-slate-300 dark:border-zinc-600 text-[10px] font-bold text-slate-800 dark:text-[#FFFFFF] flex items-center justify-center shrink-0 select-none"
        >
          {ownerInitial}
        </span>
      </div>

      {/* Linha 2: Decisor • Nicho */}
      <p className="text-xs text-slate-600 dark:text-[#E4E4E7] truncate" title={subline}>
        {subline}
      </p>

      {/* Linha 3: Pílula de Status / Reunião / Retorno com Semáforo */}
      {primaryBadge && primaryBadge.kind === 'overdue' && (
        <div className="w-full py-1 px-2 rounded-md text-xs font-semibold flex items-center justify-between gap-2 bg-red-50 border border-red-200 text-red-700 dark:bg-red-950/70 dark:border-red-500/50 dark:text-red-200 min-w-0">
          <span className="truncate font-mono tabular-nums">{primaryBadge.label}</span>
        </div>
      )}

      {primaryBadge && primaryBadge.kind === 'meeting' && (
        <div className="w-full py-1 px-2 rounded-md text-xs font-medium flex items-center justify-between gap-2 bg-indigo-50 border border-indigo-200 text-indigo-800 dark:bg-indigo-950/50 dark:border-indigo-500/35 dark:text-indigo-100 min-w-0">
          <span className="truncate font-mono tabular-nums">{primaryBadge.label}</span>
          {primaryBadge.prototypeLabel && (
            <span className="shrink-0 whitespace-nowrap text-[11px]">
              {primaryBadge.prototypeLabel}
            </span>
          )}
        </div>
      )}

      {primaryBadge && primaryBadge.kind === 'today' && (
        <div className="w-full py-1 px-2 rounded-md text-xs font-semibold flex items-center justify-between gap-2 bg-orange-50 border border-orange-200 text-orange-800 dark:bg-orange-500/20 dark:border-orange-500/50 dark:text-orange-100 min-w-0">
          <span className="truncate">{primaryBadge.label}</span>
        </div>
      )}

      {!primaryBadge && callReturnBadge && (
        <div
          data-testid={`kanban-card-return-badge-${lead.id}`}
          className={`w-full py-1 px-2 rounded-md text-xs font-semibold flex items-center justify-between gap-2 border min-w-0 ${
            callReturnBadge.urgency === 'overdue'
              ? 'bg-red-50 border-red-200 text-red-700 dark:bg-red-950/70 dark:border-red-500/55 dark:text-red-200'
              : callReturnBadge.urgency === 'today'
                ? 'bg-orange-50 border-orange-200 text-orange-800 dark:bg-orange-500/20 dark:border-orange-500/55 dark:text-orange-100'
                : 'bg-sky-50 border-sky-200 text-sky-800 dark:bg-sky-950/40 dark:border-sky-500/35 dark:text-sky-200 font-medium'
          }`}
        >
          <span className="truncate font-mono tabular-nums">{callReturnBadge.label}</span>
        </div>
      )}

      {(primaryBadge || callReturnBadge) && lead.followUpOwner?.trim() && (
        <div
          data-testid={`kanban-card-followup-owner-${lead.id}`}
          className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-[#E4E4E7] min-w-0"
        >
          <span className="truncate">Retorno atribuído:</span>
          <span className="font-semibold text-slate-900 dark:text-[#FFFFFF] whitespace-nowrap shrink-0">
            {lead.followUpOwner.trim()}
          </span>
        </div>
      )}

      {/* Linha 4: Badge de Proposta/Contrato + Diagnóstico */}
      {(proposalBadge || diagnosticLine) && (
        <div className="flex items-center gap-1.5 min-w-0">
          {proposalBadge && (
            <span
              data-testid={`kanban-card-proposal-badge-${lead.id}`}
              className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap shrink-0 ${proposalBadge.badgeClass}`}
            >
              {proposalBadge.label}
            </span>
          )}
          {diagnosticLine && (
            <p className="truncate text-[11px] text-slate-600 dark:text-[#E4E4E7]" title={diagnosticLine}>
              {diagnosticLine}
            </p>
          )}
        </div>
      )}

      {/* Linha 5: Último Contato (Data, Hora e Sócio) */}
      {lastContact ? (
        <div
          data-testid={`kanban-card-last-contact-${lead.id}`}
          title={`Último contato: ${lastContact.fullDateLabel}${lastContact.timeLabel ? ` às ${lastContact.timeLabel}` : ''} por ${lastContact.author}${lastContact.contactType ? ` (${lastContact.contactType})` : ''}`}
          className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-[#E4E4E7] min-w-0"
        >
          <Clock className="h-3 w-3 shrink-0 text-slate-400 dark:text-zinc-400" aria-hidden="true" />
          <span className="truncate text-slate-500 dark:text-[#E4E4E7]/85">Últ. contato:</span>
          <span className="shrink-0 font-mono tabular-nums font-semibold text-slate-900 dark:text-[#FFFFFF]">
            {lastContact.dateLabel}
            {lastContact.timeLabel ? ` ${lastContact.timeLabel}` : ''}
          </span>
          <span className="text-slate-400 dark:text-zinc-500 shrink-0" aria-hidden="true">
            •
          </span>
          <span className="shrink-0 font-semibold text-slate-700 dark:text-[#E4E4E7] max-w-[84px] truncate">
            {lastContact.author}
          </span>
        </div>
      ) : (
        <div
          data-testid={`kanban-card-last-contact-${lead.id}`}
          className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-[#E4E4E7]/75 min-w-0"
        >
          <Clock className="h-3 w-3 shrink-0 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
          <span className="truncate">Sem contato registrado</span>
        </div>
      )}

      {/* Linha 6: Ações Rápidas (Ligação + Copiar Telefone, 📵 +2d, WhatsApp | Valor) */}
      <div className="pt-1.5 mt-0.5 border-t border-slate-100 dark:border-zinc-800/70 flex items-center justify-between gap-2 min-w-0">
        <div className="relative z-10 flex items-center gap-1 shrink-0">
          <div className="group/phone inline-flex items-center rounded bg-slate-50 dark:bg-zinc-900/90 border border-slate-300 dark:border-zinc-700/70 hover:border-slate-400 dark:hover:border-zinc-500 transition-colors">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onIncrementCall(lead.id);
              }}
              aria-label={`+1 Ligação para ${lead.companyName}`}
              title="Registrar +1 ligação"
              className="inline-flex items-center gap-1 h-6 px-1.5 text-slate-700 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Phone className="h-3 w-3 shrink-0 text-slate-500 dark:text-zinc-400" />
              <span className="font-mono tabular-nums text-[11px] font-semibold">
                {lead.callCount}
              </span>
            </button>

            {hasPhone && (
              <button
                type="button"
                onClick={handleCopyPhone}
                aria-label={`Copiar telefone de ${lead.companyName}`}
                title={`Copiar telefone: ${lead.phone}`}
                data-testid={`kanban-card-copy-phone-${lead.id}`}
                className="inline-flex items-center justify-center h-6 w-0 overflow-hidden opacity-0 group-hover/phone:w-5 group-hover/phone:opacity-100 focus:w-5 focus:opacity-100 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white border-l border-slate-200 dark:border-zinc-700/60 transition-all cursor-pointer shrink-0"
              >
                {copiedPhone ? (
                  <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickNoAnswerPlus2d(lead.id);
            }}
            aria-label={`Não atendeu (+2 dias) para ${lead.companyName}`}
            title="Registrar: Não atendeu e agendar retorno para +2 dias"
            data-testid={`kanban-card-no-answer-${lead.id}`}
            className="inline-flex items-center gap-0.5 h-6 px-1.5 rounded bg-slate-50 dark:bg-zinc-900/90 hover:bg-orange-50 dark:hover:bg-orange-500/15 text-slate-700 dark:text-[#E4E4E7] hover:text-orange-700 dark:hover:text-orange-200 border border-slate-300 dark:border-zinc-700/70 hover:border-orange-300 dark:hover:border-orange-500/50 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <span aria-hidden="true">📵</span>
            <span>+2d</span>
          </button>

          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              aria-label={`Abrir WhatsApp de ${lead.companyName}`}
              title={`WhatsApp: ${lead.phone}`}
              data-testid={`kanban-card-whatsapp-${lead.id}`}
              className="inline-flex items-center justify-center h-6 w-6 rounded text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-500/35 transition-colors shrink-0"
            >
              <MessageCircle className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {hasEstimatedValue && (
          <span className="font-mono tabular-nums text-[11px] font-bold text-slate-900 dark:text-[#FFFFFF] truncate">
            {formatCurrencyBRL(lead.estimatedValue)}
          </span>
        )}
      </div>
    </article>
  );
}
