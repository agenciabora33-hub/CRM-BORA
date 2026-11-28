import { MessageCircle, Phone } from 'lucide-react';
import { Lead } from '../types/crm';
import {
  buildWhatsAppUrl,
  formatCompactLeadSubline,
  formatCurrencyBRL,
  getCardPrimaryStatusBadge,
  getOwnerInitial,
} from '../utils/crmLogic';

interface KanbanCardProps {
  lead: Lead;
  onSelect: (lead: Lead) => void;
  onIncrementCall: (leadId: string) => void;
  onDragStart: (e: React.DragEvent<HTMLElement>, leadId: string) => void;
}

const PROTOTYPE_TEXT_CLASS = {
  pending: 'text-red-300',
  in_progress: 'text-amber-300',
  ready: 'text-emerald-300',
} as const;

export function KanbanCard({
  lead,
  onSelect,
  onIncrementCall,
  onDragStart,
}: KanbanCardProps) {
  const primaryBadge = getCardPrimaryStatusBadge(lead);
  const whatsappUrl = buildWhatsAppUrl(lead.phone);
  const ownerInitial = getOwnerInitial(lead.owner);
  const subline = formatCompactLeadSubline(lead);
  const diagnosticLine = (lead.websiteOrSocial || '').trim();

  return (
    <article
      draggable
      onDragStart={(e) => onDragStart(e, lead.id)}
      data-testid={`kanban-card-${lead.id}`}
      className="relative group rounded-xl bg-[#18181B] border border-[#27272A] hover:border-zinc-600 focus-within:border-zinc-500 p-4 transition-colors duration-150 cursor-grab active:cursor-grabbing flex flex-col gap-3 min-w-0"
    >
      {/* Nível 1 — Topo do Card: Empresa + Avatar Inicial + Decisor • Nicho */}
      <div className="flex flex-col gap-1 min-w-0">
        <div className="flex items-start justify-between gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onSelect(lead)}
            aria-label={`Abrir detalhes de ${lead.companyName}`}
            className="text-left font-display font-semibold text-[15px] leading-snug text-white line-clamp-2 break-words cursor-pointer focus:outline-none after:absolute after:inset-0 after:rounded-xl after:content-[''] min-w-0"
          >
            {lead.companyName}
          </button>

          <span
            title={`Responsável: ${lead.owner || 'Não definido'}`}
            aria-label={`Responsável: ${lead.owner || 'Não definido'}`}
            className="h-6 w-6 rounded-full bg-zinc-800 border border-zinc-700/80 text-[11px] font-semibold text-zinc-200 flex items-center justify-center shrink-0 select-none"
          >
            {ownerInitial}
          </span>
        </div>

        <p className="text-xs text-zinc-400 truncate" title={subline}>
          {subline}
        </p>
      </div>

      {/* Nível 2 — Meio do Card: Apenas 1 Badge Crítico + 1 Linha Curta de Diagnóstico */}
      {(primaryBadge || diagnosticLine) && (
        <div className="flex flex-col gap-2 min-w-0">
          {primaryBadge && primaryBadge.kind === 'meeting' && (
            <div className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 self-start rounded-md border border-zinc-700/80 bg-[#111113] px-2.5 py-1 text-[11px] font-medium text-zinc-200">
              <span className="font-mono tabular-nums text-zinc-100">{primaryBadge.label}</span>
              <span className="text-zinc-600" aria-hidden="true">
                ·
              </span>
              <span
                className={
                  primaryBadge.prototypeTone
                    ? PROTOTYPE_TEXT_CLASS[primaryBadge.prototypeTone]
                    : 'text-zinc-300'
                }
              >
                {primaryBadge.prototypeLabel}
              </span>
            </div>
          )}

          {primaryBadge && primaryBadge.kind === 'overdue' && (
            <div className="inline-flex items-center self-start rounded-md border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-300 font-mono tabular-nums">
              {primaryBadge.label}
            </div>
          )}

          {primaryBadge && primaryBadge.kind === 'today' && (
            <div className="inline-flex items-center self-start rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300">
              {primaryBadge.label}
            </div>
          )}

          {diagnosticLine && (
            <p className="text-xs text-zinc-400 truncate" title={diagnosticLine}>
              {diagnosticLine}
            </p>
          )}
        </div>
      )}

      {/* Nível 3 — Rodapé Minimalista: Telefone (+contador), WhatsApp verde, Valor alinhado à direita */}
      <div className="pt-2.5 border-t border-zinc-800/80 flex items-center justify-between gap-2 min-w-0">
        <div className="relative z-10 flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onIncrementCall(lead.id);
            }}
            aria-label={`+1 Ligação para ${lead.companyName}`}
            title="Registrar +1 ligação"
            className="inline-flex items-center gap-1.5 h-7 px-2 rounded-md bg-[#111113] hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 hover:border-zinc-600 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Phone className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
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
              className="inline-flex items-center justify-center h-7 w-7 rounded-md text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 transition-colors shrink-0"
            >
              <MessageCircle className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        <span className="font-mono tabular-nums text-xs text-zinc-400 truncate">
          {lead.estimatedValue > 0 ? formatCurrencyBRL(lead.estimatedValue) : '—'}
        </span>
      </div>
    </article>
  );
}
