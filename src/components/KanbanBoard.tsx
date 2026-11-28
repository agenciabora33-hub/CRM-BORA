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

const STAGE_COLUMN_STYLES: Record<
  LeadStatus,
  {
    dotClass: string;
    topBorderClass: string;
    headerBgClass: string;
    collapsedLabel?: string;
    collapsedTextClass?: string;
  }
> = {
  'Para Prospectar': {
    dotClass: 'bg-zinc-400',
    topBorderClass: 'border-t-zinc-500',
    headerBgClass: 'bg-zinc-900/90',
  },
  'Interesse / Conversa': {
    dotClass: 'bg-orange-400',
    topBorderClass: 'border-t-orange-500',
    headerBgClass: 'bg-orange-500/5',
  },
  'Agendados': {
    dotClass: 'bg-sky-400',
    topBorderClass: 'border-t-sky-500',
    headerBgClass: 'bg-sky-500/5',
  },
  'Reunião / Proposta': {
    dotClass: 'bg-amber-400',
    topBorderClass: 'border-t-amber-500',
    headerBgClass: 'bg-amber-500/5',
  },
  'Fechado (Ganho)': {
    dotClass: 'bg-emerald-400',
    topBorderClass: 'border-t-emerald-500',
    headerBgClass: 'bg-emerald-500/5',
    collapsedLabel: 'FECHADO',
    collapsedTextClass: 'text-emerald-400',
  },
  'Perdido': {
    dotClass: 'bg-red-400',
    topBorderClass: 'border-t-red-500/70',
    headerBgClass: 'bg-red-500/5',
    collapsedLabel: 'PERDIDO',
    collapsedTextClass: 'text-red-400',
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
      <div className="rounded-xl border border-zinc-800/90 bg-[#101014] px-3 py-2 flex flex-wrap lg:flex-nowrap items-center gap-2">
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
            className="w-full rounded-md border border-zinc-800 bg-[#070709] pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-[#F97316] focus:outline-none"
          />
        </div>

        <div className="w-full lg:w-auto grid grid-cols-2 sm:flex sm:flex-wrap lg:flex-nowrap items-center gap-1.5 shrink-0">
          <select
            aria-label="Filtrar por sócio responsável"
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="w-full sm:w-auto rounded-md border border-zinc-800 bg-[#070709] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-[#F97316] focus:outline-none cursor-pointer"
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
            className="w-full sm:w-auto min-w-0 rounded-md border border-zinc-800 bg-[#070709] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-[#F97316] focus:outline-none cursor-pointer"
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
            className="w-full sm:w-auto min-w-0 rounded-md border border-zinc-800 bg-[#070709] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-[#F97316] focus:outline-none cursor-pointer"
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
            className="w-full sm:w-auto min-w-0 rounded-md border border-zinc-800 bg-[#070709] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-[#F97316] focus:outline-none cursor-pointer"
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
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 rounded-md border border-zinc-800 bg-[#1A1A22] hover:border-zinc-600 px-2 py-1.5 text-xs font-medium text-zinc-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span className="xl:inline">Limpar</span>
            </button>
          )}
        </div>
      </div>

      {/* Kanban Horizontal Scroll with Distinct Stage Identities & Legible Collapsed Rails */}
      <div className="flex items-stretch gap-3 overflow-x-auto kanban-scroll pb-4">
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
                    ? 'bg-orange-950/30 border-[#F97316]/60'
                    : 'bg-zinc-900 border-zinc-800/80 hover:border-zinc-600'
                }`}
              >
                <ChevronLeft className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                <div className="flex-1 flex items-center justify-center py-4 w-full">
                  <span
                    style={{ writingMode: 'vertical-rl' }}
                    className={`rotate-180 shrink-0 whitespace-nowrap font-display text-xs font-bold tracking-widest select-none ${
                      stageStyle.collapsedTextClass || 'text-zinc-300'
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
              className={`w-[310px] min-w-[310px] shrink-0 rounded-xl border border-t-2 ${stageStyle.topBorderClass} overflow-hidden flex flex-col transition-colors duration-150 ${
                isDropTarget
                  ? 'bg-orange-950/20 border-[#F97316]/60'
                  : 'bg-[#101014] border-zinc-800/80'
              }`}
            >
              {/* Stage-Colored Header Strip */}
              <div
                className={`px-3 py-2.5 border-b border-zinc-800/70 flex items-center justify-between gap-2 ${stageStyle.headerBgClass}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full shrink-0 ${stageStyle.dotClass}`}
                  />
                  <h2
                    title={status}
                    className="font-display text-[13px] font-semibold tracking-tight text-zinc-100 truncate"
                  >
                    {status}
                  </h2>
                  <span className="font-mono tabular-nums text-xs text-zinc-400 shrink-0">
                    {columnLeads.length}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {columnTotalValue > 0 && (
                    <span className="font-mono tabular-nums text-xs text-zinc-400 whitespace-nowrap">
                      {formatCurrencyBRL(columnTotalValue)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenNewProspect(status)}
                    aria-label={`Adicionar prospect em ${status}`}
                    title={`Adicionar prospect em ${status}`}
                    className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  {isCollapsible && (
                    <button
                      type="button"
                      onClick={() => toggleColumnCollapsed(status)}
                      aria-label={`Recolher coluna ${status}`}
                      title={`Recolher ${status}`}
                      className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100 transition-colors cursor-pointer"
                    >
                      <ChevronsRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Cards Stack */}
              <div className="p-2.5 flex flex-col gap-2 min-h-[160px]">
                {columnLeads.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-800/80 bg-[#070709]/40 px-3 py-8 text-center">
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
