import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  FolderOpen,
  Link2,
  MessageCircle,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import {
  Lead,
  QuoteBillingType,
  QuoteDiscountType,
  QuoteItem,
  QuoteProposal,
  QuoteStatus,
} from '../types/crm';
import { formatCurrencyBRL, formatDateBR, generateUuid } from '../utils/crmLogic';
import {
  BORA_PARTNERS,
  BORA_SERVICE_CATALOG,
  buildQuoteFilename,
  buildQuoteWhatsAppUrl,
  calculateQuoteTotals,
  createBlankQuote,
  createBlankQuoteItem,
  createDraftQuoteFromLead,
  formatValidityLabel,
  instantiateCatalogItems,
  QUOTE_STATUSES,
  resolvePartnerContact,
} from '../utils/quoteLogic';
import {
  calculateSetupInstallments,
  findMatchingOfficialPlan,
  OFFICIAL_BORA_PLANS,
  OfficialBoraPlan,
} from '../utils/proposalLogic';
import { exportProposalPdf } from '../utils/quotePdf';
import { ProposalDocument } from './ProposalDocument';

interface QuotesViewProps {
  leads: Lead[];
  quotes: QuoteProposal[];
  activeUser: string;
  logoUrl: string;
  companyName: string;
  initialLeadForQuote: Lead | null;
  onConsumeInitialLead: () => void;
  onSaveQuote: (quote: QuoteProposal) => QuoteProposal;
  onUpdateQuoteStatus: (quoteId: string, status: QuoteStatus) => void;
  onDeleteQuote: (quoteId: string) => void;
  onProposalGenerated: (quote: QuoteProposal) => void;
  onOpenLead: (lead: Lead) => void;
  onNotify: (message: string, variant?: 'success' | 'info' | 'error') => void;
}

const STATUS_BADGE_CLASSES: Record<QuoteStatus, string> = {
  Rascunho:
    'border-slate-300 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-800/80 text-slate-700 dark:text-zinc-200',
  Enviado:
    'border-sky-200 dark:border-sky-500/40 bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-200',
  Aprovado:
    'border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-200',
  Recusado:
    'border-red-200 dark:border-red-500/40 bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-200',
};

export function QuotesView({
  leads,
  quotes,
  activeUser,
  logoUrl,
  companyName,
  initialLeadForQuote,
  onConsumeInitialLead,
  onSaveQuote,
  onUpdateQuoteStatus,
  onDeleteQuote,
  onProposalGenerated,
  onOpenLead,
  onNotify,
}: QuotesViewProps) {
  const [draft, setDraft] = useState<QuoteProposal>(() => {
    if (initialLeadForQuote) {
      return createDraftQuoteFromLead(initialLeadForQuote, quotes, activeUser);
    }
    if (quotes.length > 0) {
      return quotes[0];
    }
    return createBlankQuote(quotes, activeUser);
  });

  const [mobileTab, setMobileTab] = useState<'editor' | 'preview'>('editor');
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);
  const [isRecentOpen, setIsRecentOpen] = useState(false);
  const [recentStatusFilter, setRecentStatusFilter] = useState<QuoteStatus | 'all'>('all');
  const [recentSearch, setRecentSearch] = useState('');
  const [leadSearch, setLeadSearch] = useState('');
  const [isLeadPickerOpen, setIsLeadPickerOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [previewScale, setPreviewScale] = useState(0.85);
  const [previewDocHeight, setPreviewDocHeight] = useState(1122);
  const [logoFailed, setLogoFailed] = useState(false);

  const previewViewportRef = useRef<HTMLDivElement | null>(null);
  const pdfCaptureRef = useRef<HTMLDivElement | null>(null);

  const resolvedLogoUrl = (logoUrl || '').trim() || '/logo.jpg';

  useEffect(() => {
    setLogoFailed(false);
  }, [resolvedLogoUrl]);

  useEffect(() => {
    if (!initialLeadForQuote) return;
    setDraft(createDraftQuoteFromLead(initialLeadForQuote, quotes, activeUser));
    setMobileTab('editor');
    onConsumeInitialLead();
  }, [activeUser, initialLeadForQuote, onConsumeInitialLead, quotes]);

  useEffect(() => {
    const container = previewViewportRef.current;
    if (!container) return;

    const updateScale = () => {
      const available = Math.max(280, container.clientWidth - 24);
      const nextScale = Math.min(1, available / 794);
      setPreviewScale(nextScale);
    };

    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateScale);
      observer.observe(container);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, [mobileTab]);

  useEffect(() => {
    const docEl = pdfCaptureRef.current;
    if (!docEl) return;

    const syncHeight = () => {
      const measured = Math.max(1122, docEl.scrollHeight || 1122);
      setPreviewDocHeight(measured);
    };
    syncHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(syncHeight);
      observer.observe(docEl);
      return () => observer.disconnect();
    }
  }, [draft]);

  const totals = useMemo(
    () => calculateQuoteTotals(draft.items, draft.setupDiscount, draft.monthlyDiscount),
    [draft.items, draft.setupDiscount, draft.monthlyDiscount]
  );

  const setupInstallments = useMemo(
    () => calculateSetupInstallments(totals.setupTotal),
    [totals.setupTotal]
  );

  const matchedOfficialPlan = useMemo(
    () => findMatchingOfficialPlan(totals.setupTotal, totals.monthlyTotal),
    [totals.setupTotal, totals.monthlyTotal]
  );

  const linkedLead = useMemo(
    () => (draft.leadId ? leads.find((l) => l.id === draft.leadId) ?? null : null),
    [draft.leadId, leads]
  );

  const whatsappUrl = useMemo(() => buildQuoteWhatsAppUrl(draft, totals), [draft, totals]);

  const filteredLeads = useMemo(() => {
    const q = leadSearch.trim().toLowerCase();
    const sorted = [...leads].sort((a, b) => a.companyName.localeCompare(b.companyName));
    if (!q) return sorted.slice(0, 18);
    return sorted
      .filter((l) =>
        [l.companyName, l.contactName, l.niche, l.phone].join(' ').toLowerCase().includes(q)
      )
      .slice(0, 18);
  }, [leadSearch, leads]);

  const filteredRecentQuotes = useMemo(() => {
    const q = recentSearch.trim().toLowerCase();
    return quotes.filter((item) => {
      if (recentStatusFilter !== 'all' && item.status !== recentStatusFilter) return false;
      if (q) {
        const hay = [item.code, item.clientCompany, item.clientContact, item.title]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [quotes, recentSearch, recentStatusFilter]);

  const updateDraft = (patch: Partial<QuoteProposal>) => {
    setDraft((prev) => ({
      ...prev,
      ...patch,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleLinkLead = (lead: Lead) => {
    const prefilled = createDraftQuoteFromLead(lead, quotes, activeUser);
    setDraft((prev) => ({
      ...prev,
      leadId: lead.id,
      clientCompany: prefilled.clientCompany,
      clientContact: prefilled.clientContact,
      clientPhone: prefilled.clientPhone,
      clientSegment: prefilled.clientSegment,
      diagnosticObjective: prefilled.diagnosticObjective,
    }));
    setIsLeadPickerOpen(false);
    setLeadSearch('');
    onNotify(`Lead "${lead.companyName}" vinculado ao orçamento.`, 'info');
  };

  const handleCreateBlank = () => {
    setDraft(createBlankQuote(quotes, activeUser));
    setIsRecentOpen(false);
    setMobileTab('editor');
    onNotify('Novo orçamento em branco criado.', 'info');
  };

  const handleSaveDraft = () => {
    const saved = onSaveQuote(draft);
    setDraft(saved);
    onNotify(`Orçamento ${saved.code} salvo nos rascunhos.`, 'success');
  };

  const handleDuplicateQuote = (source: QuoteProposal) => {
    const fresh = createBlankQuote(quotes, activeUser);
    const cloned: QuoteProposal = {
      ...source,
      id: fresh.id,
      code: fresh.code,
      status: 'Rascunho',
      createdAt: fresh.createdAt,
      updatedAt: fresh.updatedAt,
      issueDate: fresh.issueDate,
      items: source.items.map((item) => ({ ...item, id: generateUuid() })),
    };
    const saved = onSaveQuote(cloned);
    setDraft(saved);
    setIsRecentOpen(false);
    onNotify(`Cópia ${saved.code} criada como rascunho.`, 'success');
  };

  const handleAddCatalogEntry = (catalogId: string) => {
    const nextItems = instantiateCatalogItems(catalogId);
    if (nextItems.length === 0) return;
    updateDraft({ items: [...draft.items, ...nextItems] });
    setIsCatalogOpen(false);
    onNotify('Serviço adicionado do catálogo Bora.', 'success');
  };

  const handleApplyOfficialPlan = (plan: OfficialBoraPlan) => {
    const nextItems = instantiateCatalogItems(plan.catalogId);
    if (nextItems.length === 0) return;
    updateDraft({
      items: nextItems,
      setupDiscount: { type: 'fixed', value: 0 },
      monthlyDiscount: { type: 'fixed', value: 0 },
      paymentSetupTerms: `2x de ${formatCurrencyBRL(
        calculateSetupInstallments(plan.setupValue).entry50
      )} (50% na aprovação e 50% na entrega)`,
    });
    onNotify(`${plan.optionLabel} (${plan.shortName}) aplicado ao orçamento!`, 'success');
  };

  const handleAddBlankItem = () => {
    updateDraft({ items: [...draft.items, createBlankQuoteItem('setup')] });
  };

  const handleUpdateItem = (itemId: string, patch: Partial<QuoteItem>) => {
    updateDraft({
      items: draft.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
    });
  };

  const handleMoveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.items.length) return;
    const copy = [...draft.items];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    updateDraft({ items: copy });
  };

  const handleDuplicateItem = (item: QuoteItem) => {
    const idx = draft.items.findIndex((i) => i.id === item.id);
    const clone: QuoteItem = { ...item, id: generateUuid() };
    const copy = [...draft.items];
    copy.splice(idx + 1, 0, clone);
    updateDraft({ items: copy });
  };

  const handleDeleteItem = (itemId: string) => {
    updateDraft({ items: draft.items.filter((i) => i.id !== itemId) });
  };

  const handleGeneratePdf = async () => {
    if (!pdfCaptureRef.current) {
      onNotify('Pré-visualização indisponível para exportação.', 'error');
      return;
    }

    setIsExportingPdf(true);
    try {
      const nextStatus: QuoteStatus = draft.status === 'Rascunho' ? 'Enviado' : draft.status;
      const finalizedQuote: QuoteProposal = {
        ...draft,
        status: nextStatus,
        validityText:
          draft.validityPreset === 'custom'
            ? draft.validityText
            : formatValidityLabel(draft.issueDate, draft.validityPreset, draft.validityText),
        updatedAt: new Date().toISOString(),
      };

      const filename = buildQuoteFilename(finalizedQuote.clientCompany);
      await exportProposalPdf(pdfCaptureRef.current, filename);

      const saved = onSaveQuote(finalizedQuote);
      setDraft(saved);
      onProposalGenerated(saved);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao gerar arquivo PDF';
      onNotify(`Não foi possível gerar o PDF: ${msg}`, 'error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleCopyDirectLink = async () => {
    const shareUrl = `${window.location.origin}/?view=quotes`;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        onNotify('Link direto do módulo de Orçamentos copiado!', 'success');
        return;
      }
    } catch {
      // Fallback below
    }
    onNotify(`Acesse pelo link: ${shareUrl}`, 'info');
  };

  const activePartner = resolvePartnerContact(draft.author);

  const inputClass =
    'w-full rounded-md border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] px-2.5 py-1.5 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none';
  const labelClass = 'block text-[11px] font-medium text-slate-700 dark:text-zinc-300 mb-1';

  return (
    <section aria-label="Gerador de Orçamentos e Propostas PDF" className="flex flex-col gap-3">
      {/* Top Action Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs dark:shadow-none px-3.5 py-3 flex flex-wrap items-center justify-between gap-3 transition-colors">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="h-9 px-2 py-1 rounded-lg bg-zinc-950 dark:bg-black border border-slate-300 dark:border-zinc-800 flex items-center justify-center shrink-0">
            {!logoFailed ? (
              <img
                src={resolvedLogoUrl}
                alt={`Logo ${companyName || 'Bora Digital Strategy'}`}
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="h-6 w-auto max-w-[96px] object-contain"
              />
            ) : (
              <FileText className="h-4 w-4 text-[#F97316]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                Orçamentos & Propostas PDF
              </h1>
              <span className="font-mono tabular-nums text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-[#09090B] border border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200">
                {draft.code}
              </span>
              <select
                aria-label="Status do orçamento"
                value={draft.status}
                onChange={(e) => {
                  const nextStatus = e.target.value as QuoteStatus;
                  updateDraft({ status: nextStatus });
                  if (quotes.some((q) => q.id === draft.id)) {
                    onUpdateQuoteStatus(draft.id, nextStatus);
                  }
                }}
                className={`text-[11px] font-semibold rounded-md border px-2 py-0.5 cursor-pointer focus:outline-none ${STATUS_BADGE_CLASSES[draft.status]}`}
              >
                {QUOTE_STATUSES.map((st) => (
                  <option key={st} value={st} className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-100">
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
              {companyName || 'Bora Digital Strategy'} · Editor ao vivo + Exportação A4 + Registro automático no CRM
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsRecentOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              isRecentOpen
                ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-200'
                : 'border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#18181B] text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5 text-[#F97316]" />
            <span>Recentes ({quotes.length})</span>
          </button>

          <button
            type="button"
            onClick={handleCreateBlank}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#18181B] hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400" />
            <span>Novo</span>
          </button>

          <button
            type="button"
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#18181B] hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400" />
            <span>Salvar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void handleCopyDirectLink();
            }}
            title="Copiar link direto para o módulo de Orçamentos"
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#18181B] hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Link2 className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400" />
            <span>Copiar Link</span>
          </button>

          {whatsappUrl ? (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="quote-whatsapp-btn"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-600/20 hover:bg-emerald-100 dark:hover:bg-emerald-600/30 text-xs font-semibold text-emerald-700 dark:text-emerald-200 transition-colors whitespace-nowrap"
            >
              <MessageCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Enviar Resumo no WhatsApp</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              title="Preencha o WhatsApp do cliente para habilitar o envio"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#18181B] text-xs font-medium text-slate-400 dark:text-zinc-500 cursor-not-allowed whitespace-nowrap"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Enviar Resumo no WhatsApp</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              void handleGeneratePdf();
            }}
            disabled={isExportingPdf}
            data-testid="generate-pdf-btn"
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-xs font-bold text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{isExportingPdf ? 'Gerando PDF...' : 'Gerar e Baixar PDF'}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Recent Quotes Panel */}
      {isRecentOpen && (
        <div
          data-testid="recent-quotes-panel"
          className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs dark:shadow-none p-3.5 flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-200">
                Orçamentos Gerados Recentemente
              </span>
              <div className="flex flex-wrap gap-1">
                {(['all', ...QUOTE_STATUSES] as const).map((statusOpt) => (
                  <button
                    key={statusOpt}
                    type="button"
                    onClick={() => setRecentStatusFilter(statusOpt)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium border cursor-pointer ${
                      recentStatusFilter === statusOpt
                        ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/20 text-orange-700 dark:text-orange-200'
                        : 'border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {statusOpt === 'all' ? 'Todos' : statusOpt}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={recentSearch}
                  onChange={(e) => setRecentSearch(e.target.value)}
                  placeholder="Buscar por código ou cliente..."
                  className="rounded-md border border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] pl-8 pr-2.5 py-1 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none w-56"
                />
              </div>
              <button
                type="button"
                onClick={() => setIsRecentOpen(false)}
                aria-label="Fechar orçamentos recentes"
                className="p-1 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {filteredRecentQuotes.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-zinc-500 border border-dashed border-slate-300 dark:border-zinc-800 rounded-lg">
              Nenhum orçamento salvo ainda nesta visualização. Gere um PDF ou clique em Salvar para manter o histórico aqui.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {filteredRecentQuotes.map((item) => {
                const qTotals = calculateQuoteTotals(
                  item.items,
                  item.setupDiscount,
                  item.monthlyDiscount
                );
                const isCurrent = item.id === draft.id;
                return (
                  <div
                    key={item.id}
                    className={`rounded-lg border p-3 flex flex-col gap-2 bg-slate-50 dark:bg-[#09090B] ${
                      isCurrent ? 'border-orange-500/60' : 'border-slate-200 dark:border-zinc-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-orange-600 dark:text-orange-400">
                            {item.code}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${STATUS_BADGE_CLASSES[item.status]}`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-slate-900 dark:text-zinc-100 truncate mt-1">
                          {item.clientCompany || 'Cliente sem nome'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                          Emissão {formatDateBR(item.issueDate)}
                          {item.clientContact ? ` · ${item.clientContact}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono tabular-nums text-[11px]">
                        <div className="font-bold text-slate-900 dark:text-zinc-100">
                          {formatCurrencyBRL(qTotals.setupTotal)}
                        </div>
                        {qTotals.monthlyTotal > 0 && (
                          <div className="text-emerald-700 dark:text-emerald-400">
                            +{formatCurrencyBRL(qTotals.monthlyTotal)}/mês
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200 dark:border-zinc-800/80">
                      <select
                        aria-label={`Alterar status ${item.code}`}
                        value={item.status}
                        onChange={(e) => {
                          const nextStatus = e.target.value as QuoteStatus;
                          onUpdateQuoteStatus(item.id, nextStatus);
                          if (item.id === draft.id) {
                            updateDraft({ status: nextStatus });
                          }
                        }}
                        className="rounded border border-slate-300 dark:border-zinc-800 bg-white dark:bg-[#18181B] px-1.5 py-0.5 text-[11px] text-slate-800 dark:text-zinc-200 cursor-pointer"
                      >
                        {QUOTE_STATUSES.map((st) => (
                          <option key={st} value={st} className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-100">
                            {st}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDraft(item);
                            setIsRecentOpen(false);
                          }}
                          className="px-2 py-1 rounded bg-white dark:bg-[#18181B] hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-300 dark:border-zinc-700 text-[11px] font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer"
                        >
                          Abrir
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateQuote(item)}
                          title="Duplicar orçamento"
                          aria-label={`Duplicar ${item.code}`}
                          className="p-1 rounded bg-white dark:bg-[#18181B] hover:bg-slate-100 dark:hover:bg-zinc-800 border border-slate-300 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteQuote(item.id)}
                          title="Excluir orçamento"
                          aria-label={`Excluir ${item.code}`}
                          className="p-1 rounded bg-white dark:bg-[#18181B] hover:bg-red-50 dark:hover:bg-red-500/20 border border-slate-300 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Mobile Tab Switcher */}
      <div className="flex lg:hidden items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-1">
        <button
          type="button"
          onClick={() => setMobileTab('editor')}
          className={`flex-1 py-2 rounded-md text-xs font-semibold cursor-pointer ${
            mobileTab === 'editor'
              ? 'bg-[#F97316] dark:bg-[#18181B] text-white'
              : 'text-slate-600 dark:text-zinc-400'
          }`}
        >
          Editar Proposta
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('preview')}
          className={`flex-1 py-2 rounded-md text-xs font-semibold cursor-pointer ${
            mobileTab === 'preview'
              ? 'bg-[#F97316] dark:bg-[#18181B] text-white'
              : 'text-slate-600 dark:text-zinc-400'
          }`}
        >
          Pré-visualização A4
        </button>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Editor Panel */}
        <div
          className={`lg:col-span-5 flex flex-col gap-3 ${
            mobileTab === 'editor' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* CRM Lead Binding */}
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs dark:shadow-none p-3.5 flex flex-col gap-2.5 transition-colors">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Link2 className="h-4 w-4 text-[#F97316] shrink-0" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-200 truncate">
                  Vínculo com Lead do CRM
                </span>
              </div>
              {linkedLead ? (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenLead(linkedLead)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300 cursor-pointer"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Ver Lead</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateDraft({ leadId: null })}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-300 cursor-pointer"
                  >
                    <Unlink className="h-3 w-3" />
                    <span>Desvincular</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsLeadPickerOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-md border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-500/15 hover:bg-orange-100 dark:hover:bg-orange-500/25 px-2.5 py-1 text-[11px] font-semibold text-orange-700 dark:text-orange-200 cursor-pointer"
                >
                  <Link2 className="h-3 w-3" />
                  <span>Vincular a um Lead do CRM</span>
                </button>
              )}
            </div>

            {linkedLead && (
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-emerald-800 dark:text-emerald-200 truncate flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{linkedLead.companyName}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-zinc-300 truncate">
                    Etapa atual: <strong className="text-slate-900 dark:text-white">{linkedLead.status}</strong> · Ao baixar PDF, registra histórico e valor automaticamente.
                  </div>
                </div>
              </div>
            )}

            {isLeadPickerOpen && (
              <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] p-2.5 flex flex-col gap-2">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={leadSearch}
                    onChange={(e) => setLeadSearch(e.target.value)}
                    placeholder="Buscar empresa, decisor ou nicho..."
                    className="w-full rounded-md border border-slate-300 dark:border-zinc-800 bg-white dark:bg-[#111114] pl-8 pr-2.5 py-1.5 text-xs text-slate-900 dark:text-zinc-100 focus:border-orange-500 focus:outline-none"
                  />
                </div>
                <div className="max-h-44 overflow-y-auto modal-scroll flex flex-col gap-1">
                  {filteredLeads.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => handleLinkLead(l)}
                      className="w-full text-left px-2.5 py-1.5 rounded-md hover:bg-slate-200/70 dark:hover:bg-zinc-800/80 flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-zinc-100 truncate">{l.companyName}</div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                          {l.contactName || 'Sem decisor'} · {l.niche}
                        </div>
                      </div>
                      <span className="text-[10px] font-medium text-orange-600 dark:text-orange-300 shrink-0">
                        {l.status}
                      </span>
                    </button>
                  ))}
                  {filteredLeads.length === 0 && (
                    <p className="text-[11px] text-slate-500 dark:text-zinc-500 py-3 text-center">
                      Nenhum lead encontrado.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Proposal Header & Client Metadata */}
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs dark:shadow-none p-3.5 flex flex-col gap-3 transition-colors">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-200">
              Cabeçalho & Dados do Prospect
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="sm:col-span-2">
                <label htmlFor="quote-title" className={labelClass}>
                  Título da Proposta
                </label>
                <input
                  id="quote-title"
                  type="text"
                  value={draft.title}
                  onChange={(e) => updateDraft({ title: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="quote-subtitle" className={labelClass}>
                  Subtítulo / Promessa
                </label>
                <input
                  id="quote-subtitle"
                  type="text"
                  value={draft.subtitle}
                  onChange={(e) => updateDraft({ subtitle: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="quote-code" className={labelClass}>
                  Código da Proposta
                </label>
                <input
                  id="quote-code"
                  type="text"
                  value={draft.code}
                  onChange={(e) => updateDraft({ code: e.target.value })}
                  className={`${inputClass} font-mono`}
                />
              </div>

              <div>
                <label htmlFor="quote-issue-date" className={labelClass}>
                  Data de Emissão
                </label>
                <input
                  id="quote-issue-date"
                  type="date"
                  value={draft.issueDate}
                  onChange={(e) => updateDraft({ issueDate: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="quote-author-partner" className={labelClass}>
                  Sócio Responsável na Proposta
                </label>
                <select
                  id="quote-author-partner"
                  value={activePartner.displayName}
                  onChange={(e) => updateDraft({ author: e.target.value })}
                  className={`${inputClass} cursor-pointer`}
                >
                  <option value={BORA_PARTNERS.claudio.displayName} className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-100">
                    {BORA_PARTNERS.claudio.displayName} — {BORA_PARTNERS.claudio.phoneDisplay}
                  </option>
                  <option value={BORA_PARTNERS.elizandra.displayName} className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-100">
                    {BORA_PARTNERS.elizandra.displayName} — {BORA_PARTNERS.elizandra.phoneDisplay}
                  </option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <span className={labelClass}>Validade da Proposta</span>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { value: '7', label: '7 dias' },
                      { value: '15', label: '15 dias' },
                      { value: '30', label: '30 dias' },
                      { value: 'custom', label: 'Personalizada' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateDraft({ validityPreset: opt.value })}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                        draft.validityPreset === opt.value
                          ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/20 text-orange-700 dark:text-orange-200'
                          : 'border-slate-300 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {draft.validityPreset === 'custom' && (
                  <input
                    type="text"
                    value={draft.validityText}
                    onChange={(e) => updateDraft({ validityText: e.target.value })}
                    placeholder="Ex: Condição válida até sexta-feira"
                    className={`${inputClass} mt-1.5`}
                  />
                )}
              </div>

              <div>
                <label htmlFor="quote-client-company" className={labelClass}>
                  Empresa Cliente
                </label>
                <input
                  id="quote-client-company"
                  type="text"
                  value={draft.clientCompany}
                  onChange={(e) => updateDraft({ clientCompany: e.target.value })}
                  placeholder="Ex: Clínica Serra Saúde"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="quote-client-contact" className={labelClass}>
                  Nome do Contato / Decisor
                </label>
                <input
                  id="quote-client-contact"
                  type="text"
                  value={draft.clientContact}
                  onChange={(e) => updateDraft({ clientContact: e.target.value })}
                  placeholder="Ex: Dra. Marina"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="quote-client-phone" className={labelClass}>
                  WhatsApp / Telefone
                </label>
                <input
                  id="quote-client-phone"
                  type="text"
                  value={draft.clientPhone}
                  onChange={(e) => updateDraft({ clientPhone: e.target.value })}
                  placeholder="(54) 99999-9999"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="quote-client-segment" className={labelClass}>
                  Segmento / Nicho
                </label>
                <input
                  id="quote-client-segment"
                  type="text"
                  value={draft.clientSegment}
                  onChange={(e) => updateDraft({ clientSegment: e.target.value })}
                  placeholder="Clínica, Imobiliária, Serviços..."
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="quote-client-location" className={labelClass}>
                  Cidade / Região
                </label>
                <input
                  id="quote-client-location"
                  type="text"
                  value={draft.clientLocation}
                  onChange={(e) => updateDraft({ clientLocation: e.target.value })}
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="quote-diagnostic" className={labelClass}>
                  Diagnóstico Comercial / Objetivo do Projeto
                </label>
                <textarea
                  id="quote-diagnostic"
                  rows={3}
                  value={draft.diagnosticObjective}
                  onChange={(e) => updateDraft({ diagnosticObjective: e.target.value })}
                  className={`${inputClass} resize-y`}
                />
              </div>
            </div>
          </div>

          {/* Dynamic Service Items Builder */}
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs dark:shadow-none p-3.5 flex flex-col gap-3 transition-colors">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-200">
                Serviços, Pacotes & Escopo ({draft.items.length})
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsCatalogOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-md border border-orange-300 dark:border-orange-500/40 bg-orange-50 dark:bg-orange-500/15 hover:bg-orange-100 dark:hover:bg-orange-500/25 px-2.5 py-1 text-[11px] font-semibold text-orange-700 dark:text-orange-200 cursor-pointer"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>+ Adicionar do Catálogo Bora</span>
                </button>
                <button
                  type="button"
                  onClick={handleAddBlankItem}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-[#18181B] hover:bg-slate-100 dark:hover:bg-zinc-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>+ Item em Branco</span>
                </button>
              </div>
            </div>

            {/* 1-Click Official Plans Bar */}
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                Planos Oficiais Bora (1 clique para aplicar)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                {OFFICIAL_BORA_PLANS.map((plan) => {
                  const isActive = matchedOfficialPlan?.id === plan.id;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      data-testid={`quote-official-plan-${plan.id}`}
                      onClick={() => handleApplyOfficialPlan(plan)}
                      className={`text-left rounded-lg border p-2 transition-colors cursor-pointer ${
                        isActive
                          ? 'border-orange-500 bg-orange-50 dark:bg-orange-500/15 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] text-slate-700 dark:text-zinc-300 hover:border-slate-400 dark:hover:border-zinc-700 hover:bg-slate-100 dark:hover:bg-[#18181B]'
                      }`}
                    >
                      <div className="text-[10px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                        {plan.optionLabel}
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-zinc-100 leading-tight mt-0.5">
                        {plan.shortName}
                      </div>
                      <div className="mt-1 font-mono tabular-nums text-[11px] text-slate-700 dark:text-zinc-200">
                        {formatCurrencyBRL(plan.setupValue)}{' '}
                        <span className="text-emerald-700 dark:text-emerald-400">
                          +{formatCurrencyBRL(plan.monthlyFee)}/m
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {isCatalogOpen && (
              <div
                data-testid="bora-catalog-picker"
                className="rounded-lg border border-orange-300 dark:border-orange-500/35 bg-orange-50/40 dark:bg-[#09090B] p-2.5 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-orange-700 dark:text-orange-300 uppercase tracking-wider">
                    Catálogo Oficial Bora Digital Strategy
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsCatalogOpen(false)}
                    aria-label="Fechar catálogo"
                    className="text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="max-h-60 overflow-y-auto modal-scroll flex flex-col gap-1.5 pr-1">
                  {BORA_SERVICE_CATALOG.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => handleAddCatalogEntry(entry.id)}
                      className="w-full text-left rounded-md border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111114] hover:border-orange-500/50 hover:bg-slate-50 dark:hover:bg-[#18181B] px-2.5 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {entry.name}
                        </div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                          {entry.category === 'combo'
                            ? 'Combo (Setup + Mensal)'
                            : entry.category === 'avulso'
                              ? 'Setup Único'
                              : 'Recorrência Mensal'}
                        </div>
                      </div>
                      <span className="font-mono tabular-nums text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        {entry.summaryPrice}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              {draft.items.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] p-3 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                      Item #{idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMoveItem(idx, -1)}
                        disabled={idx === 0}
                        aria-label={`Mover item ${idx + 1} para cima`}
                        className="p-1 rounded border border-slate-300 dark:border-zinc-800 bg-white dark:bg-[#18181B] text-slate-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveItem(idx, 1)}
                        disabled={idx === draft.items.length - 1}
                        aria-label={`Mover item ${idx + 1} para baixo`}
                        className="p-1 rounded border border-slate-300 dark:border-zinc-800 bg-white dark:bg-[#18181B] text-slate-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateItem(item)}
                        aria-label={`Duplicar item ${idx + 1}`}
                        className="p-1 rounded border border-slate-300 dark:border-zinc-800 bg-white dark:bg-[#18181B] text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item.id)}
                        aria-label={`Excluir item ${idx + 1}`}
                        className="p-1 rounded border border-slate-300 dark:border-zinc-800 bg-white dark:bg-[#18181B] text-slate-500 dark:text-zinc-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className={labelClass}>Tag / Categoria</label>
                      <input
                        type="text"
                        value={item.badge}
                        onChange={(e) => handleUpdateItem(item.id, { badge: e.target.value })}
                        placeholder="Ex: Mais Escolhido"
                        className={inputClass}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className={labelClass}>Nome do Serviço</label>
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => handleUpdateItem(item.id, { title: e.target.value })}
                        placeholder="Ex: Site Profissional de Alta Conversão"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>Entregáveis (1 por linha)</label>
                    <textarea
                      rows={3}
                      value={item.deliverables}
                      onChange={(e) => handleUpdateItem(item.id, { deliverables: e.target.value })}
                      placeholder="Descreva os entregáveis linha por linha..."
                      className={`${inputClass} resize-y`}
                    />
                  </div>

                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-6">
                      <label className={labelClass}>Cobrança</label>
                      <select
                        value={item.billingType}
                        onChange={(e) =>
                          handleUpdateItem(item.id, {
                            billingType: e.target.value as QuoteBillingType,
                          })
                        }
                        className={inputClass}
                      >
                        <option value="setup" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-100">Investimento Único (Setup)</option>
                        <option value="monthly" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-100">Mensalidade (Recorrente)</option>
                        <option value="bonus" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-100">Bônus / Cortesia</option>
                      </select>
                    </div>

                    <div className="col-span-2">
                      <label className={labelClass}>Qtd</label>
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) =>
                          handleUpdateItem(item.id, {
                            quantity: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </div>

                    <div className="col-span-4">
                      <label className={labelClass}>Valor Unit. (R$)</label>
                      <input
                        type="number"
                        min={0}
                        step="1"
                        disabled={item.billingType === 'bonus'}
                        value={item.billingType === 'bonus' ? 0 : item.unitPrice}
                        onChange={(e) =>
                          handleUpdateItem(item.id, {
                            unitPrice: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className={`${inputClass} font-mono tabular-nums disabled:opacity-50`}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Discounts & Investment Totals */}
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs dark:shadow-none p-3.5 flex flex-col gap-3 transition-colors">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-200">
              Descontos & Resumo Financeiro
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Desconto Setup</span>
                  <span className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-white">
                    {formatCurrencyBRL(totals.setupTotal)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Tipo de desconto no setup"
                    value={draft.setupDiscount.type}
                    onChange={(e) =>
                      updateDraft({
                        setupDiscount: {
                          ...draft.setupDiscount,
                          type: e.target.value as QuoteDiscountType,
                        },
                      })
                    }
                    className="rounded-md border border-slate-300 dark:border-zinc-800 bg-white dark:bg-[#18181B] px-2 py-1.5 text-xs text-slate-800 dark:text-zinc-200"
                  >
                    <option value="fixed" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-100">R$</option>
                    <option value="percent" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-100">%</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    aria-label="Valor de desconto no setup"
                    value={draft.setupDiscount.value}
                    onChange={(e) =>
                      updateDraft({
                        setupDiscount: {
                          ...draft.setupDiscount,
                          value: Math.max(0, Number(e.target.value) || 0),
                        },
                      })
                    }
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#09090B] p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Desconto Mensal</span>
                  <span className="font-mono tabular-nums text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {formatCurrencyBRL(totals.monthlyTotal)}/mês
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Tipo de desconto mensal"
                    value={draft.monthlyDiscount.type}
                    onChange={(e) =>
                      updateDraft({
                        monthlyDiscount: {
                          ...draft.monthlyDiscount,
                          type: e.target.value as QuoteDiscountType,
                        },
                      })
                    }
                    className="rounded-md border border-slate-300 dark:border-zinc-800 bg-white dark:bg-[#18181B] px-2 py-1.5 text-xs text-slate-800 dark:text-zinc-200"
                  >
                    <option value="fixed" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-100">R$</option>
                    <option value="percent" className="bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-100">%</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    aria-label="Valor de desconto mensal"
                    value={draft.monthlyDiscount.value}
                    onChange={(e) =>
                      updateDraft({
                        monthlyDiscount: {
                          ...draft.monthlyDiscount,
                          value: Math.max(0, Number(e.target.value) || 0),
                        },
                      })
                    }
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Commercial Terms & Notes */}
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs dark:shadow-none p-3.5 flex flex-col gap-2.5 transition-colors">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-zinc-200">
              Condições Comerciais & Prazos
            </span>

            <div>
              <label htmlFor="quote-payment-setup" className={labelClass}>
                Condição de Pagamento (Setup)
              </label>
              <input
                id="quote-payment-setup"
                type="text"
                value={draft.paymentSetupTerms}
                onChange={(e) => updateDraft({ paymentSetupTerms: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="quote-payment-monthly" className={labelClass}>
                Condição de Faturamento Mensal
              </label>
              <input
                id="quote-payment-monthly"
                type="text"
                value={draft.paymentMonthlyTerms}
                onChange={(e) => updateDraft({ paymentMonthlyTerms: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="quote-delivery-deadline" className={labelClass}>
                Prazo Estimado de Entrega
              </label>
              <input
                id="quote-delivery-deadline"
                type="text"
                value={draft.deliveryDeadline}
                onChange={(e) => updateDraft({ deliveryDeadline: e.target.value })}
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="quote-ad-budget" className={labelClass}>
                Nota sobre Verba de Tráfego Pago (Google Ads)
              </label>
              <textarea
                id="quote-ad-budget"
                rows={2}
                value={draft.adBudgetNote}
                onChange={(e) => updateDraft({ adBudgetNote: e.target.value })}
                className={`${inputClass} resize-y`}
              />
            </div>

            <div>
              <label htmlFor="quote-general-notes" className={labelClass}>
                Observações Gerais (opcional)
              </label>
              <textarea
                id="quote-general-notes"
                rows={2}
                value={draft.generalNotes}
                onChange={(e) => updateDraft({ generalNotes: e.target.value })}
                placeholder="Condições adicionais ou garantias combinadas na call..."
                className={`${inputClass} resize-y`}
              />
            </div>
          </div>
        </div>

        {/* Right Live A4 Preview Panel */}
        <div
          className={`lg:col-span-7 flex flex-col gap-2 lg:sticky lg:top-[84px] ${
            mobileTab === 'preview' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shadow-xs dark:shadow-none px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 transition-colors">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-zinc-300">
              <span className="font-bold text-slate-900 dark:text-white">Pré-visualização A4 ao vivo</span>
              <span className="text-slate-400 dark:text-zinc-500">·</span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                {buildQuoteFilename(draft.clientCompany)}
              </span>
            </div>
            <div className="flex items-center gap-3 font-mono tabular-nums text-xs">
              <span className="text-slate-600 dark:text-zinc-300">
                Setup: <strong className="text-slate-900 dark:text-white">{formatCurrencyBRL(totals.setupTotal)}</strong>{' '}
                <span className="text-orange-600 dark:text-orange-300">
                  (2x de {formatCurrencyBRL(setupInstallments.entry50)})
                </span>
              </span>
              {totals.monthlyTotal > 0 && (
                <span className="text-emerald-700 dark:text-emerald-400">
                  Mensal: <strong>{formatCurrencyBRL(totals.monthlyTotal)}/mês</strong>
                </span>
              )}
            </div>
          </div>

          <div
            ref={previewViewportRef}
            data-testid="proposal-preview-container"
            className="rounded-xl border border-slate-300 dark:border-zinc-800 bg-slate-200/80 dark:bg-[#18181B] p-3 overflow-x-hidden overflow-y-auto max-h-[calc(100vh-165px)] modal-scroll flex justify-center transition-colors"
          >
            <div
              style={{
                width: `${794 * previewScale}px`,
                height: `${previewDocHeight * previewScale}px`,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  transform: `scale(${previewScale})`,
                  transformOrigin: 'top left',
                  width: '794px',
                  boxShadow: '0 20px 45px rgba(0, 0, 0, 0.35)',
                  borderRadius: '4px',
                  overflow: 'hidden',
                }}
              >
                <ProposalDocument
                  quote={draft}
                  logoUrl={resolvedLogoUrl}
                  companyName={companyName}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Off-screen native 794px render target for crisp 2x PDF generation across all viewports */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: '-12000px',
          top: 0,
          width: '794px',
          pointerEvents: 'none',
          opacity: 1,
        }}
      >
        <div ref={pdfCaptureRef} style={{ width: '794px' }}>
          <ProposalDocument
            quote={draft}
            logoUrl={resolvedLogoUrl}
            companyName={companyName}
          />
        </div>
      </div>
    </section>
  );
}
