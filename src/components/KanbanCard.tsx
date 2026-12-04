import { Clock, MessageCircle, Phone } from 'lucide-react';
import { Lead } from '../types/crm';
import {
  buildWhatsAppUrl,
  formatCompactLeadSubline,
  formatCurrencyBRL,
  getCallReturnBadge,
  getCardPrimaryStatusBadge,
  getLastContactInfo,
  getOwnerInitial,
  normalizeDiagnosticDisplay,
} from '../utils/crmLogic';

interface KanbanCardProps {
  lead: Lead;
  onSelect: (lead: Lead) => void;
  onIncrementCall: (leadId: string) => void;
  onDragStart: (e: React.DragEvent<HTMLElement>, leadId: string) => void;
}

export function KanbanCard({
  lead,
  onSelect,
  onIncrementCall,
  onDragStart,
}: KanbanCardProps) {
  const primaryBadge = getCardPrimaryStatusBadge(lead);
  const callReturnBadge = getCallReturnBadge(lead);
  const lastContact = getLastContactInfo(lead);
  const whatsappUrl = buildWhatsAppUrl(lead.phone);
  const ownerInitial = getOwnerInitial(lead.owner);
  const subline = formatCompactLeadSubline(lead);
  const diagnosticLine = normalizeDiagnosticDisplay(lead.websiteOrSocial || '');
  const hasEstimatedValue = Number(lead.estimatedValue) > 0;

  return (
    <article
      draggable
      onDragStart={(e) => onDragStart(e, lead.id)}
      data-testid={`kanban-card-${lead.id}`}
      className="relative group rounded-xl bg-[#1A1A22] border border-zinc-700/60 shadow-sm hover:bg-[#22222C] hover:border-orange-500/50 focus-within:border-orange-500/60 p-3 transition-colors duration-150 cursor-grab active:cursor-grabbing flex flex-col gap-1.5 min-w-0"
    >
      {/* Linha 1: Título da Empresa + Avatar Sócio (w-5 h-5) */}
      <div className="flex items-start justify-between gap-2 min-w-0">
        <button
          type="button"
          onClick={() => onSelect(lead)}
          aria-label={`Abrir detalhes de ${lead.companyName}`}
          className="text-left font-display text-[14px] font-semibold text-white leading-snug line-clamp-2 break-words cursor-pointer focus:outline-none after:absolute after:inset-0 after:rounded-xl after:content-[''] min-w-0"
        >
          {lead.companyName}
        </button>

        <span
          title={`Responsável: ${lead.owner || 'Não definido'}`}
          aria-label={`Responsável: ${lead.owner || 'Não definido'}`}
          className="h-5 w-5 rounded-full bg-zinc-800 border border-zinc-700/80 text-[10px] font-semibold text-zinc-200 flex items-center justify-center shrink-0 select-none"
        >
          {ownerInitial}
        </span>
      </div>

      {/* Linha 2: Decisor • Nicho */}
      <p className="text-xs text-zinc-400 truncate" title={subline}>
        {subline}
      </p>

      {/* Linha 3: Pílula Única Fina de Data + Status do Modelo ou Retorno de Ligação */}
      {primaryBadge && primaryBadge.kind === 'overdue' && (
        <div className="w-full py-1 px-2 rounded-md text-xs font-medium flex items-center justify-between gap-2 bg-red-950/60 border border-red-500/40 text-red-300 min-w-0">
          <span className="truncate font-mono tabular-nums">{primaryBadge.label}</span>
        </div>
      )}

      {primaryBadge && primaryBadge.kind === 'meeting' && (
        <div className="w-full py-1 px-2 rounded-md text-xs font-medium flex items-center justify-between gap-2 bg-indigo-950/50 border border-indigo-500/30 text-indigo-200 min-w-0">
          <span className="truncate font-mono tabular-nums">{primaryBadge.label}</span>
          {primaryBadge.prototypeLabel && (
            <span className="shrink-0 whitespace-nowrap text-[11px]">
              {primaryBadge.prototypeLabel}
            </span>
          )}
        </div>
      )}

      {primaryBadge && primaryBadge.kind === 'today' && (
        <div className="w-full py-1 px-2 rounded-md text-xs font-medium flex items-center justify-between gap-2 bg-amber-950/50 border border-amber-500/30 text-amber-200 min-w-0">
          <span className="truncate">{primaryBadge.label}</span>
        </div>
      )}

      {!primaryBadge && callReturnBadge && (
        <div className={`w-full py-1 px-2 rounded-md text-xs font-medium flex items-center justify-between gap-2 border min-w-0 ${
          callReturnBadge.isOverdue
            ? 'bg-red-950/50 border-red-500/40 text-red-300'
            : 'bg-sky-950/40 border-sky-500/30 text-sky-200'
        }`}>
          <span className="truncate font-mono tabular-nums">{callReturnBadge.label}</span>
        </div>
      )}

      {/* Linha 4: Diagnóstico em 1 linha normalizada */}
      {diagnosticLine && (
        <p className="truncate text-[11px] text-zinc-500" title={diagnosticLine}>
          {diagnosticLine}
        </p>
      )}

      {/* Linha 5: Último Contato (Data, Hora e Sócio) */}
      {lastContact ? (
        <div
          data-testid={`kanban-card-last-contact-${lead.id}`}
          title={`Último contato: ${lastContact.fullDateLabel}${lastContact.timeLabel ? ` às ${lastContact.timeLabel}` : ''} por ${lastContact.author}${lastContact.contactType ? ` (${lastContact.contactType})` : ''}`}
          className="flex items-center gap-1 text-[11px] text-zinc-400 min-w-0"
        >
          <Clock className="h-3 w-3 shrink-0 text-zinc-500" aria-hidden="true" />
          <span className="truncate text-zinc-500">Últ. contato:</span>
          <span className="shrink-0 font-mono tabular-nums text-zinc-300">
            {lastContact.dateLabel}
            {lastContact.timeLabel ? ` ${lastContact.timeLabel}` : ''}
          </span>
          <span className="text-zinc-600 shrink-0" aria-hidden="true">
            •
          </span>
          <span className="shrink-0 font-medium text-zinc-200 max-w-[84px] truncate">
            {lastContact.author}
          </span>
        </div>
      ) : (
        <div
          data-testid={`kanban-card-last-contact-${lead.id}`}
          className="flex items-center gap-1 text-[11px] text-zinc-500/80 min-w-0"
        >
          <Clock className="h-3 w-3 shrink-0 text-zinc-600" aria-hidden="true" />
          <span className="truncate">Sem contato registrado</span>
        </div>
      )}

      {/* Linha 6: Rodapé Limpo (Telefone + WhatsApp | Valor apenas se > 0) */}
      <div className="pt-1.5 mt-0.5 border-t border-zinc-800/70 flex items-center justify-between gap-2 min-w-0">
        <div className="relative z-10 flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onIncrementCall(lead.id);
            }}
            aria-label={`+1 Ligação para ${lead.companyName}`}
            title="Registrar +1 ligação"
            className="inline-flex items-center gap-1 h-6 px-1.5 rounded bg-zinc-900/90 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-700/70 hover:border-zinc-500 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Phone className="h-3 w-3 shrink-0 text-zinc-400" />
            <span className="font-mono tabular-nums text-[11px] font-medium">
              {lead.callCount}
            </span>
          </button>

          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              aria-label={`Abrir WhatsApp de ${lead.companyName}`}
              title={`WhatsApp: ${lead.phone}`}
              className="inline-flex items-center justify-center h-6 w-6 rounded text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 transition-colors shrink-0"
            >
              <MessageCircle className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {hasEstimatedValue && (
          <span className="font-mono tabular-nums text-[11px] font-medium text-emerald-300/90 truncate">
            {formatCurrencyBRL(lead.estimatedValue)}
          </span>
        )}
      </div>
    </article>
  );
}
