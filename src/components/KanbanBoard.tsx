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
  overdueOnly?: boolean;
  prototypeQueueOnly?: boolean;
  onClearQuickFilters?: () => void;
  onSelectLead: (lead: Lead) => void;
  onIncrementCall: (leadId: string) => void;
  onMoveStatus: (leadId: string, nextStatus: LeadStatus) => void;
  onOpenNewProspect: (initialStatus?: LeadStatus) => void;
}

const STAGE_DOT_COLORS: Record<LeadStatus, string> = {
  'Para Prospectar': 'bg-zinc-400',
  'Interesse / Conversa': 'bg-orange-400',
  'Agendados': 'bg-sky-400',
  'Reunião / Proposta': 'bg-amber-400',
  'Fechado (Ganho)': 'bg-emerald-400',
  'Perdido': 'bg-zinc-600',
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
  overdueOnly = false,
  prototypeQueueOnly = false,
  onClearQuickFilters,
  onSelectLead,
  onIncrementCall,
  onMoveStatus,
  onOpenNewProspect,
}: KanbanBoardProps) {
  const [draggedLeadId, setDraggedLeadId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<LeadStatus | null>(null);
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [nicheFilter, setNicheFilter] = useState<string>('all');
  const [followUpFilter, setFollowUpFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('recent');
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
      sortBy,
    });
    return prototypeQueueOnly ? base.filter(isLeadPendingPrototypeForMeeting) : base;
  }, [leads, search, ownerFilter, nicheFilter, followUpFilter, overdueOnly, sortBy, prototypeQueueOnly]);

  const hasActiveFilters =
    overdueOnly ||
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
    setSortBy('recent');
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

  return (
    <section aria-label="Quadro Kanban de Prospecção" className="flex flex-col gap-3">
      {/* Faixa 2 — Barra Inline Compacta: Funil (N) + Busca + Dropdowns */}
      <div className="rounded-xl border border-zinc-800/90 bg-[#111113] px-3 py-2 flex flex-wrap lg:flex-nowrap items-center gap-2">
        <div className="flex items-center gap-2 shrink-0 pr-1">
          <h1 className="font-display text-sm sm:text-base font-semibold tracking-tight text-white whitespace-nowrap">
            Funil{' '}
            <span className="font-mono tabular-nums font-normal text-zinc-400">
              ({hasActiveFilters ? `${visibleLeads.length}/${leads.length}` : leads.length})
            </span>
          </h1>
        </div>

        <div className="hidden lg:block h-5 w-px bg-zinc-800 shrink-0" aria-hidden="true" />

        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-3.5 w-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar empresa, decisor, telefone..."
            aria-label="Buscar leads no funil"
            className="w-full rounded-md border border-zinc-800 bg-[#09090B] pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#F97316] focus:outline-none"
          />
        </div>

        <div className="w-full lg:w-auto grid grid-cols-2 sm:flex sm:flex-wrap lg:flex-nowrap items-center gap-1.5 shrink-0">
          <select
            aria-label="Filtrar por sócio responsável"
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="w-full sm:w-auto rounded-md border border-zinc-800 bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-[#F97316] focus:outline-none cursor-pointer"
          >
            <option value="all">Sócios ({leads.length})</option>
            {availableOwners.map((member) => {
              const count = leads.filter((l) => l.owner === member).length;
              return (
                <option key={member} value={member}>
                  {member} ({count})
                </option>
              );
            })}
          </select>

          <select
            aria-label="Filtrar por nicho"
            value={nicheFilter}
            onChange={(e) => setNicheFilter(e.target.value)}
            className="w-full sm:w-auto min-w-0 rounded-md border border-zinc-800 bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-[#F97316] focus:outline-none cursor-pointer"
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
            className="w-full sm:w-auto min-w-0 rounded-md border border-zinc-800 bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-[#F97316] focus:outline-none cursor-pointer"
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
            className="w-full sm:w-auto min-w-0 rounded-md border border-zinc-800 bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-[#F97316] focus:outline-none cursor-pointer"
          >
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
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 rounded-md border border-zinc-800 bg-[#18181B] hover:border-zinc-600 px-2 py-1.5 text-xs font-medium text-zinc-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span className="xl:inline">Limpar</span>
            </button>
          )}
        </div>
      </div>

      {/* Kanban Horizontal Scroll with Wide Columns (315px) & Collapsible Terminal Stages */}
      <div className="flex items-stretch gap-3 overflow-x-auto kanban-scroll pb-4">
        {LEAD_STATUSES.map((status) => {
          const columnLeads = visibleLeads.filter((l) => l.status === status);
          const columnTotalValue = columnLeads.reduce(
            (sum, l) => sum + (Number(l.estimatedValue) || 0),
            0
          );
          const isDropTarget = dragOverColumn === status;
          const isCollapsible = COLLAPSIBLE_STAGES.has(status);
          const isCollapsed = isCollapsible && Boolean(collapsedColumns[status]);

          if (isCollapsed) {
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
                className={`w-11 min-w-[44px] shrink-0 min-h-[420px] rounded-xl border py-3 px-1 flex flex-col items-center justify-between transition-colors duration-150 cursor-pointer ${
                  isDropTarget
                    ? 'bg-orange-950/30 border-[#F97316]/60'
                    : 'bg-[#111113] border-zinc-800/80 hover:border-zinc-600'
                }`}
              >
                <div className="flex flex-col items-center gap-2">
                  <ChevronLeft className="h-3.5 w-3.5 text-zinc-400" />
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${STAGE_DOT_COLORS[status]}`}
                  />
                  <span className="font-mono tabular-nums text-xs font-medium text-zinc-300">
                    {columnLeads.length}
                  </span>
                </div>

                <span className="[writing-mode:vertical-rl] rotate-180 text-xs font-medium text-zinc-400 tracking-wide whitespace-nowrap select-none">
                  {status}
                </span>

                <span className="font-mono tabular-nums text-[10px] text-zinc-500 [writing-mode:vertical-rl] rotate-180 whitespace-nowrap">
                  {formatCurrencyBRL(columnTotalValue)}
                </span>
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
              className={`w-[310px] min-w-[310px] shrink-0 rounded-xl border p-3 flex flex-col gap-3 transition-colors duration-150 ${
                isDropTarget
                  ? 'bg-orange-950/20 border-[#F97316]/60'
                  : 'bg-[#111113] border-zinc-800/80'
              }`}
            >
              {/* Clean Column Header: Stage Dot + Stage Name + Discreet Count + Soft Gray Value */}
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full shrink-0 ${STAGE_DOT_COLORS[status]}`}
                  />
                  <h2
                    title={status}
                    className="font-display text-[13px] font-semibold tracking-tight text-zinc-100 truncate"
                  >
                    {status}
                  </h2>
                  <span className="font-mono tabular-nums text-xs text-zinc-500 shrink-0">
                    {columnLeads.length}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <span className="font-mono tabular-nums text-xs text-zinc-500 whitespace-nowrap">
                    {formatCurrencyBRL(columnTotalValue)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenNewProspect(status)}
                    aria-label={`Adicionar prospect em ${status}`}
                    title={`Adicionar prospect em ${status}`}
                    className="p-1 rounded hover:bg-zinc-800 text-zinc-500 hover:text-zinc-100 transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  {isCollapsible && (
                    <button
                      type="button"
                      onClick={() => toggleColumnCollapsed(status)}
                      aria-label={`Recolher coluna ${status}`}
                      title={`Recolher ${status}`}
                      className="p-1 rounded hover:bg-zinc-800 text-zinc-500 hover:text-zinc-100 transition-colors cursor-pointer"
                    >
                      <ChevronsRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Cards Stack */}
              <div className="flex flex-col gap-2.5 min-h-[160px]">
                {columnLeads.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-800/80 bg-[#09090B]/40 px-3 py-8 text-center">
                    <p className="text-xs text-zinc-500">Nenhum lead nesta etapa</p>
                  </div>
                ) : (
                  columnLeads.map((lead) => (
                    <KanbanCard
                      key={lead.id}
                      lead={lead}
                      onSelect={onSelectLead}
                      onIncrementCall={onIncrementCall}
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
