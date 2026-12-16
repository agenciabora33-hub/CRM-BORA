import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronsRight, Plus, Search, X } from 'lucide-react';
import { LEAD_STATUSES, Lead, LeadStatus } from '../types/crm';
import {
  filterLeads,
  formatCurrencyBRL,
  isLeadPendingPrototypeForMeeting,
  NICHE_SUGGESTIONS,
} from '../utils/crmLogic';
import { KanbanCard } from './KanbanCard';

interface KanbanBoardProps {
  leads: Lead[];
  teamMembers: [string, string];
  quoteLeadIds?: ReadonlySet<string>;
  overdueOnly?: boolean;
  callReturnDueOnly?: boolean;
  prototypeQueueOnly?: boolean;
  onClearQuickFilters?: () => void;
  onSelectLead: (lead: Lead) => void;
  onIncrementCall: (leadId: string) => void;
  onQuickNoAnswerPlus2d: (leadId: string) => void;
  onCopyPhone?: (phone: string, companyName: string) => void;
  onMoveStatus: (leadId: string, nextStatus: LeadStatus) => void;
  onOpenNewProspect: (initialStatus?: LeadStatus) => void;
}

const STAGE_COLUMN_STYLES: Record<
  LeadStatus,
  {
    dotClass: string;
    topBorderClass: string;
    collapsedLabel?: string;
    collapsedTextClass?: string;
  }
> = {
  'Para Prospectar': {
    dotClass: 'bg-slate-400 dark:bg-zinc-400',
    topBorderClass: 'border-t-slate-400 dark:border-t-zinc-500',
  },
  'Interesse / Conversa': {
    dotClass: 'bg-orange-500 dark:bg-orange-400',
    topBorderClass: 'border-t-orange-500',
  },
  'Agendados': {
    dotClass: 'bg-sky-500 dark:bg-sky-400',
    topBorderClass: 'border-t-sky-500',
  },
  'Proposta Enviada': {
    dotClass: 'bg-amber-500 dark:bg-amber-400',
    topBorderClass: 'border-t-amber-500',
  },
  'Fechado (Ganho)': {
    dotClass: 'bg-emerald-500 dark:bg-emerald-400',
    topBorderClass: 'border-t-emerald-500',
    collapsedLabel: 'FECHADO',
    collapsedTextClass: 'text-emerald-700 dark:text-emerald-400',
  },
  'Perdido': {
    dotClass: 'bg-red-500 dark:bg-red-400',
    topBorderClass: 'border-t-red-500/80 dark:border-t-red-500/70',
    collapsedLabel: 'PERDIDO',
    collapsedTextClass: 'text-red-700 dark:text-red-400',
  },
};

const COLLAPSIBLE_STAGES = new Set<LeadStatus>(['Fechado (Ganho)', 'Perdido']);
const COLLAPSED_COLUMNS_STORAGE_KEY = 'bora_crm_collapsed_columns_v1';

function loadInitialCollapsedColumns(): Record<string, boolean> {
  const defaults: Record<string, boolean> = {
    'Fechado (Ganho)': true,
    'Perdido': true,
  };
  try {
    const raw = localStorage.getItem(COLLAPSED_COLUMNS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return {
        'Fechado (Ganho)': Boolean(parsed['Fechado (Ganho)'] ?? true),
        'Perdido': Boolean(parsed['Perdido'] ?? true),
      };
    }
  } catch {
    // Ignore invalid storage state
  }
  return defaults;
}

export function KanbanBoard({
  leads,
  teamMembers,
  quoteLeadIds,
  overdueOnly = false,
  callReturnDueOnly = false,
  prototypeQueueOnly = false,
  onClearQuickFilters,
  onSelectLead,
  onIncrementCall,
  onQuickNoAnswerPlus2d,
  onCopyPhone,
  onMoveStatus,
  onOpenNewProspect,
}: KanbanBoardProps) {
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<LeadStatus | null>(null);
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [nicheFilter, setNicheFilter] = useState<string>('all');
  const [followUpFilter, setFollowUpFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('priority');
  const [collapsedColumns, setCollapsedColumns] = useState<Record<string, boolean>>(
    loadInitialCollapsedColumns
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        COLLAPSED_COLUMNS_STORAGE_KEY,
        JSON.stringify(collapsedColumns)
      );
    } catch {
      // Ignore storage write errors
    }
  }, [collapsedColumns]);

  const toggleColumnCollapsed = (status: LeadStatus) => {
    if (!COLLAPSIBLE_STAGES.has(status)) return;
    setCollapsedColumns((prev) => ({
      ...prev,
      [status]: !prev[status],
    }));
  };

  const availableOwners = useMemo(
    () => Array.from(new Set([...teamMembers, ...leads.map((l) => l.owner.trim()).filter(Boolean)])),
    [leads, teamMembers]
  );

  const availableNiches = useMemo(
    () =>
      Array.from(
        new Set([...NICHE_SUGGESTIONS, ...leads.map((l) => l.niche.trim()).filter(Boolean)])
      ),
    [leads]
  );

  const visibleLeads = useMemo(() => {
    const base = filterLeads(leads, {
      search,
      owner: ownerFilter,
      niche: nicheFilter,
      followUpFilter,
      onlyOverdue: overdueOnly,
      onlyCallReturnDue: callReturnDueOnly,
      sortBy,
    });
    return prototypeQueueOnly ? base.filter(isLeadPendingPrototypeForMeeting) : base;
  }, [
    leads,
    search,
    ownerFilter,
    nicheFilter,
    followUpFilter,
    overdueOnly,
    callReturnDueOnly,
    sortBy,
    prototypeQueueOnly,
  ]);

  const hasActiveFilters =
    overdueOnly ||
    callReturnDueOnly ||
    prototypeQueueOnly ||
    search.trim() !== '' ||
    ownerFilter !== 'all' ||
    nicheFilter !== 'all' ||
    followUpFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setOwnerFilter('all');
    setNicheFilter('all');
    setFollowUpFilter('all');
    setSortBy('priority');
    onClearQuickFilters?.();
  };

  const handleDragStart = (e: React.DragEvent<HTMLElement>, leadId: string) => {
    setDraggedLeadId(leadId);
    e.dataTransfer.setData('text/plain', leadId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent<HTMLElement>, status: LeadStatus) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== status) {
      setDragOverColumn(status);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLElement>, status: LeadStatus) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggedLeadId;
    setDragOverColumn(null);
    setDraggedLeadId(null);
    if (id) {
      onMoveStatus(id, status);
    }
  };

  const selectClass =
    'w-full sm:w-auto min-w-0 rounded-md border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#070709] px-2 py-1 text-xs text-slate-900 dark:text-zinc-200 focus:border-[#F97316] focus:outline-none cursor-pointer';

  return (
    <section aria-label="Quadro Kanban de Prospecção" className="flex flex-col gap-2.5">
      {/* Faixa 2 — Barra Compacta: Funil (N) + Busca + Pílulas de Carteira + Dropdowns */}
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800/90 bg-white dark:bg-[#101014] shadow-xs dark:shadow-none px-3 py-1.5 flex flex-wrap xl:flex-nowrap items-center gap-2 transition-colors duration-200">
        <div className="flex items-center gap-2 shrink-0 pr-0.5">
          <h1 className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            Funil{' '}
            <span className="font-mono tabular-nums font-normal text-slate-500 dark:text-zinc-400">
              ({hasActiveFilters ? `${visibleLeads.length}/${leads.length}` : leads.length})
            </span>
          </h1>
        </div>

        <div className="hidden xl:block h-4 w-px bg-slate-200 dark:bg-zinc-800 shrink-0" aria-hidden="true" />

        {/* Pílulas rápidas de 1 clique por sócio (Filtro de Carteira) */}
        <div
          role="group"
          aria-label="Filtrar carteira por sócio"
          data-testid="owner-filter-pills"
          className="flex items-center gap-1 shrink-0 flex-wrap"
        >
          <button
            type="button"
            onClick={() => setOwnerFilter('all')}
            aria-pressed={ownerFilter === 'all'}
            className={`px-2.5 py-1 rounded-full border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              ownerFilter === 'all'
                ? 'border-[#F97316] bg-[#F97316] text-white dark:bg-[#F97316]/20 dark:text-white font-semibold'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:text-slate-900 dark:border-zinc-800 dark:bg-[#070709] dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white'
            }`}
          >
            Todos <span className="font-mono tabular-nums">({leads.length})</span>
          </button>

          {availableOwners.map((member) => {
            const count = leads.filter((l) => l.owner === member).length;
            const active = ownerFilter === member;
            return (
              <button
                key={member}
                type="button"
                onClick={() => setOwnerFilter(active ? 'all' : member)}
                aria-pressed={active}
                className={`px-2.5 py-1 rounded-full border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[#F97316] bg-[#F97316] text-white dark:bg-[#F97316]/20 dark:text-white font-semibold'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:text-slate-900 dark:border-zinc-800 dark:bg-[#070709] dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-white'
                }`}
              >
                {member} <span className="font-mono tabular-nums">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="relative flex-1 min-w-[180px]">
          <Search className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar empresa, decisor, telefone..."
            aria-label="Buscar leads no funil"
            className="w-full rounded-md border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#070709] pl-8 pr-3 py-1 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-[#F97316] focus:outline-none"
          />
        </div>

        <div className="w-full xl:w-auto grid grid-cols-3 sm:flex sm:flex-wrap xl:flex-nowrap items-center gap-1.5 shrink-0">
          <select
            aria-label="Filtrar por nicho"
            value={nicheFilter}
            onChange={(e) => setNicheFilter(e.target.value)}
            className={selectClass}
          >
            <option value="all">Nichos</option>
            {availableNiches.map((niche) => (
              <option key={niche} value={niche}>
                {niche}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por follow-up"
            value={followUpFilter}
            onChange={(e) => setFollowUpFilter(e.target.value)}
            className={selectClass}
          >
            <option value="all">Follow-ups</option>
            <option value="overdue">Vencidos</option>
            <option value="today">Para hoje</option>
            <option value="upcoming">Próx. 3 dias</option>
          </select>

          <select
            aria-label="Ordenar leads"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className={selectClass}
          >
            <option value="priority">Prioridade</option>
            <option value="recent">Recentes</option>
            <option value="valueDesc">Maior R$</option>
            <option value="nameAsc">Nome A-Z</option>
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              aria-label="Limpar filtros"
              title="Limpar todos os filtros"
              className="col-span-3 sm:col-span-1 inline-flex items-center justify-center gap-1 rounded-md border border-slate-300 dark:border-zinc-800 bg-slate-100 dark:bg-[#1A1A22] hover:border-slate-400 dark:hover:border-zinc-600 px-2 py-1 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Limpar</span>
            </button>
          )}
        </div>
      </div>

      {/* Kanban Horizontal Scroll with Sticky Column Headers */}
      <div className="flex items-stretch gap-3 overflow-x-auto kanban-scroll pb-3">
        {LEAD_STATUSES.map((status) => {
          const columnLeads = visibleLeads.filter((l) => l.status === status);
          const columnTotalValue = columnLeads.reduce(
            (sum, l) => sum + (Number(l.estimatedValue) || 0),
            0
          );
          const stageStyle = STAGE_COLUMN_STYLES[status];
          const isDropTarget = dragOverColumn === status;
          const isCollapsible = COLLAPSIBLE_STAGES.has(status);
          const isCollapsed = isCollapsible && Boolean(collapsedColumns[status]);

          if (isCollapsed) {
            const collapsedTitle = `${stageStyle.collapsedLabel || status.toUpperCase()} (${columnLeads.length})`;
            return (
              <button
                key={status}
                type="button"
                data-testid={`kanban-col-collapsed-${status}`}
                aria-expanded={false}
                aria-label={`Expandir coluna ${status} (${columnLeads.length} leads)`}
                title={`Expandir ${status} (${columnLeads.length})`}
                onClick={() => toggleColumnCollapsed(status)}
                onDragOver={(e) => handleDragOver(e, status)}
                onDragLeave={() => setDragOverColumn((prev) => (prev === status ? null : prev))}
                onDrop={(e) => handleDrop(e, status)}
                className={`w-[44px] min-w-[44px] shrink-0 min-h-[420px] rounded-xl border border-t-2 ${stageStyle.topBorderClass} py-3 px-1 flex flex-col items-center justify-start transition-colors duration-150 cursor-pointer ${
                  isDropTarget
                    ? 'bg-orange-50 border-[#F97316] dark:bg-orange-950/30 dark:border-[#F97316]/60'
                    : 'bg-[#ECEFF3] border-slate-200 hover:border-slate-300 dark:bg-zinc-900 dark:border-zinc-800/80 dark:hover:border-zinc-600'
                }`}
              >
                <ChevronLeft className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                <div className="flex-1 flex items-center justify-center py-4 w-full">
                  <span
                    style={{ writingMode: 'vertical-rl' }}
                    className={`rotate-180 shrink-0 whitespace-nowrap font-display text-xs font-bold tracking-widest select-none ${
                      stageStyle.collapsedTextClass || 'text-slate-700 dark:text-zinc-300'
                    }`}
                  >
                    {collapsedTitle}
                  </span>
                </div>
              </button>
            );
          }

          return (
            <div
              key={status}
              data-testid={`kanban-col-${status}`}
              onDragOver={(e) => handleDragOver(e, status)}
              onDragLeave={() => setDragOverColumn((prev) => (prev === status ? null : prev))}
              onDrop={(e) => handleDrop(e, status)}
              className={`w-[310px] min-w-[310px] shrink-0 md:max-h-[calc(100vh-180px)] md:overflow-y-auto kanban-scroll rounded-xl border border-t-2 ${stageStyle.topBorderClass} flex flex-col transition-colors duration-150 ${
                isDropTarget
                  ? 'bg-orange-50/70 border-[#F97316] dark:bg-orange-950/20 dark:border-[#F97316]/60'
                  : 'bg-[#ECEFF3] border-slate-200 dark:bg-[#101014] dark:border-zinc-800/80'
              }`}
            >
              {/* Sticky Stage Header */}
              <div
                data-testid={`kanban-col-header-${status}`}
                className="sticky top-0 z-20 bg-slate-50/95 dark:bg-[#070709] backdrop-blur-xs px-3 py-2 border-b border-slate-200 dark:border-zinc-800/80 flex items-center justify-between gap-2 shrink-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full shrink-0 ${stageStyle.dotClass}`}
                  />
                  <h2
                    title={status}
                    className="font-display text-[13px] font-bold tracking-tight text-slate-900 dark:text-white truncate"
                  >
                    {status}
                  </h2>
                  <span className="font-mono tabular-nums text-xs font-medium text-slate-600 dark:text-zinc-300 shrink-0">
                    {columnLeads.length}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {columnTotalValue > 0 && (
                    <span className="font-mono tabular-nums text-xs font-semibold text-slate-700 dark:text-zinc-200 whitespace-nowrap">
                      {formatCurrencyBRL(columnTotalValue)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenNewProspect(status)}
                    aria-label={`Adicionar prospect em ${status}`}
                    title={`Adicionar prospect em ${status}`}
                    className="p-1 rounded hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  {isCollapsible && (
                    <button
                      type="button"
                      onClick={() => toggleColumnCollapsed(status)}
                      aria-label={`Recolher coluna ${status}`}
                      title={`Recolher ${status}`}
                      className="p-1 rounded hover:bg-slate-200 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <ChevronsRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Cards Stack */}
              <div className="p-2.5 flex flex-col gap-2 min-h-[160px]">
                {columnLeads.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-zinc-800/80 bg-white/70 dark:bg-[#070709]/40 px-3 py-8 text-center">
                    <p className="text-xs text-slate-500 dark:text-zinc-400">Nenhum lead nesta etapa</p>
                  </div>
                ) : (
                  columnLeads.map((lead) => (
                    <KanbanCard
                      key={lead.id}
                      lead={lead}
                      hasSavedQuote={quoteLeadIds?.has(lead.id)}
                      onSelect={onSelectLead}
                      onIncrementCall={onIncrementCall}
                      onQuickNoAnswerPlus2d={onQuickNoAnswerPlus2d}
                      onCopyPhone={onCopyPhone}
                      onDragStart={handleDragStart}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
