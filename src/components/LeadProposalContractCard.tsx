import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSignature,
  FileText,
  Link2,
  Loader2,
  MessageCircle,
} from 'lucide-react';
import { ContractStatus, Lead, ServiceLog } from '../types/crm';
import {
  formatCurrencyBRL,
  formatCurrentTimestampBR,
  generateUuid,
} from '../utils/crmLogic';
import {
  buildProposalWhatsAppShareUrl,
  buildPublicProposalUrl,
  calculateSetupInstallments,
  CONTRACT_STATUS_META,
  findMatchingOfficialPlan,
  normalizeContractStatus,
  normalizeProposalScopes,
  OFFICIAL_BORA_PLANS,
  OfficialBoraPlan,
  PROPOSAL_SCOPE_OPTIONS,
} from '../utils/proposalLogic';
import {
  buildLeadProposalDocumentQuote,
  buildQuoteFilename,
} from '../utils/quoteLogic';
import { exportProposalPdf } from '../utils/quotePdf';
import { ProposalDocument } from './ProposalDocument';

interface LeadProposalContractCardProps {
  draft: Lead;
  activeUser: string;
  logoUrl?: string;
  companyName?: string;
  onUpdateDraft: (patch: Partial<Lead>) => void;
  onSaveImmediate: (nextLead: Lead, toastLabel: string) => void;
  onGenerateQuote?: (lead: Lead) => void;
}

export function LeadProposalContractCard({
  draft,
  activeUser,
  logoUrl = '',
  companyName = 'Bora Digital Strategy',
  onUpdateDraft,
  onSaveImmediate,
  onGenerateQuote,
}: LeadProposalContractCardProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedContract, setCopiedContract] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const pdfCaptureRef = useRef<HTMLDivElement | null>(null);

  const selectedScopes = normalizeProposalScopes(draft.proposalScopes);
  const setupValue = Math.max(0, Number(draft.estimatedValue) || 0);
  const monthlyFee = Math.max(0, Number(draft.proposalMonthlyFee) || 0);
  const installments = calculateSetupInstallments(setupValue);
  const matchedPlan = findMatchingOfficialPlan(setupValue, monthlyFee);
  const contractStatus = normalizeContractStatus(draft.contractStatus);
  const statusMeta = CONTRACT_STATUS_META[contractStatus];
  const publicUrl = buildPublicProposalUrl(draft.id);
  const whatsappShareUrl = buildProposalWhatsAppShareUrl(draft, publicUrl);
  const documentQuote = buildLeadProposalDocumentQuote(draft, activeUser);

  const visibleScopeChoices = Array.from(
    new Set([...selectedScopes, ...PROPOSAL_SCOPE_OPTIONS])
  );

  const handleSelectOfficialPlan = (plan: OfficialBoraPlan) => {
    onUpdateDraft({
      estimatedValue: plan.setupValue,
      proposalMonthlyFee: plan.monthlyFee,
      proposalScopes: [...plan.deliverables],
    });
  };

  const handleToggleScope = (scope: string) => {
    const exists = selectedScopes.includes(scope);
    const nextScopes = exists
      ? selectedScopes.filter((item) => item !== scope)
      : [...selectedScopes, scope];
    onUpdateDraft({ proposalScopes: nextScopes });
  };

  const handleGeneratePdfDirect = async () => {
    if (!pdfCaptureRef.current || isExportingPdf) return;
    setPdfError(null);
    setIsExportingPdf(true);
    try {
      const filename = buildQuoteFilename(draft.companyName || 'Cliente');
      await exportProposalPdf(pdfCaptureRef.current, filename);

      const nextStatus: ContractStatus =
        contractStatus === 'not_sent' ? 'awaiting_acceptance' : contractStatus;
      const pdfLog: ServiceLog = {
        id: generateUuid(),
        timestamp: formatCurrentTimestampBR(),
        author: activeUser || draft.owner || 'Cláudio',
        contactType: 'WhatsApp',
        targetStatus: draft.status,
        scheduledBadge: '📄 Orçamento PDF Gerado',
        content: `Proposta PDF gerada (${matchedPlan ? matchedPlan.shortName : 'Personalizada'} · Setup ${formatCurrencyBRL(setupValue)}${monthlyFee > 0 ? ` · Mensal ${formatCurrencyBRL(monthlyFee)}` : ''}).`,
      };

      const nextLogs = [
        pdfLog,
        ...(Array.isArray(draft.serviceLogs) ? draft.serviceLogs : []),
      ];

      const nextLead: Lead = {
        ...draft,
        proposalScopes: selectedScopes,
        contractStatus: nextStatus,
        callCount: nextLogs.length,
        serviceLogs: nextLogs,
      };

      onSaveImmediate(nextLead, 'Orçamento PDF gerado e baixado com link de aprovação!');
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : 'Não foi possível gerar o PDF neste momento.'
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleCopyProposalLink = async () => {
    const nextStatus: ContractStatus =
      contractStatus === 'not_sent' ? 'awaiting_acceptance' : contractStatus;
    const nextLead: Lead = {
      ...draft,
      proposalScopes: selectedScopes,
      contractStatus: nextStatus,
    };

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(publicUrl);
      }
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore restricted clipboard environments; still persist awaiting status
    }

    onSaveImmediate(
      nextLead,
      'Link da proposta gerado e copiado! Status atualizado para Aguardando Aceite.'
    );
  };

  const handleShareOnWhatsApp = () => {
    if (contractStatus === 'not_sent') {
      const nextLead: Lead = {
        ...draft,
        proposalScopes: selectedScopes,
        contractStatus: 'awaiting_acceptance',
      };
      onSaveImmediate(nextLead, 'Proposta preparada e marcada como Aguardando Aceite.');
    }
  };

  const inputClass =
    'w-full rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:border-[#F97316] focus:outline-none';
  const labelClass = 'block text-xs font-semibold text-slate-800 dark:text-white mb-1 truncate';

  return (
    <div
      data-testid="lead-proposal-contract-card"
      className="rounded-xl border border-slate-200 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] shadow-xs dark:shadow-none p-4 flex flex-col gap-3.5 shrink-0 transition-colors"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileSignature className="h-4 w-4 text-[#F97316] shrink-0" />
          <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider truncate">
            Proposta Comercial & Contrato (Autentique)
          </h3>
        </div>
        <span
          data-testid="lead-contract-status-badge"
          className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${statusMeta.badgeClass}`}
        >
          {statusMeta.label}
        </span>
      </div>

      {/* 1-Click Official Plans Selector */}
      <div className="flex flex-col gap-2">
        <span className={labelClass}>Planos Oficiais Agência Bora (1 clique para aplicar)</span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {OFFICIAL_BORA_PLANS.map((plan) => {
            const isSelected = matchedPlan?.id === plan.id;
            const split = calculateSetupInstallments(plan.setupValue);
            return (
              <button
                key={plan.id}
                type="button"
                data-testid={`select-official-plan-${plan.id}`}
                onClick={() => handleSelectOfficialPlan(plan)}
                className={`text-left rounded-lg border p-2.5 transition-colors cursor-pointer flex flex-col justify-between gap-1.5 ${
                  isSelected
                    ? 'border-[#F97316] bg-orange-50 dark:bg-orange-500/15 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] text-slate-900 dark:text-white hover:border-slate-400 dark:hover:border-zinc-500'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                      {plan.optionLabel}
                    </span>
                    <span className="text-[10px] font-medium text-slate-500 dark:text-[#E4E4E7] truncate">
                      {plan.badge}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight mt-0.5">
                    {plan.shortName}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-[#E4E4E7] leading-snug line-clamp-2 mt-0.5">
                    {plan.title}
                  </div>
                </div>
                <div className="pt-1.5 border-t border-slate-200 dark:border-[#2E2E38] font-mono tabular-nums text-[11px]">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {formatCurrencyBRL(plan.setupValue)}
                  </div>
                  <div className="text-[10px] text-orange-600 dark:text-orange-300">
                    2x de {formatCurrencyBRL(split.entry50)}
                  </div>
                  <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    + {formatCurrencyBRL(plan.monthlyFee)}/mês
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scope Configuration */}
      <div className="flex flex-col gap-1.5">
        <span className={labelClass}>Escopo & Entregáveis Inclusos (editável)</span>
        <div className="grid grid-cols-1 gap-1.5">
          {visibleScopeChoices.map((scope) => {
            const checked = selectedScopes.includes(scope);
            return (
              <label
                key={scope}
                className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition-colors select-none ${
                  checked
                    ? 'border-[#F97316]/60 bg-orange-50 dark:bg-orange-500/10 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] text-slate-600 dark:text-[#E4E4E7] hover:border-slate-400 dark:hover:border-zinc-500'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => handleToggleScope(scope)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#070709] accent-[#F97316] shrink-0 cursor-pointer"
                />
                <span className="leading-snug text-slate-800 dark:text-white">{scope}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Custom Scope Notes */}
      <div>
        <label htmlFor="proposal-scope-notes" className={labelClass}>
          Observações Específicas do Escopo (opcional)
        </label>
        <input
          id="proposal-scope-notes"
          type="text"
          value={draft.proposalScopeNotes || ''}
          onChange={(e) => onUpdateDraft({ proposalScopeNotes: e.target.value })}
          placeholder="Ex: Integração com agenda médica, página de implantes e formulário WhatsApp..."
          className={inputClass}
        />
      </div>

      {/* Setup & Monthly Pricing */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="proposal-setup-value" className={labelClass}>
            Valor do Setup Inicial (R$)
          </label>
          <input
            id="proposal-setup-value"
            type="number"
            min="0"
            step="50"
            value={setupValue}
            onChange={(e) =>
              onUpdateDraft({
                estimatedValue: Math.max(0, Number(e.target.value) || 0),
              })
            }
            className={`${inputClass} font-mono tabular-nums`}
          />
          <p
            data-testid="proposal-installments-summary"
            className="mt-1 text-[11px] font-mono tabular-nums text-orange-600 dark:text-orange-300 leading-snug"
          >
            2x de {formatCurrencyBRL(installments.entry50)} — 50% aprovação / 50% entrega
          </p>
        </div>

        <div>
          <label htmlFor="proposal-monthly-fee" className={labelClass}>
            Manutenção & Gestão Mensal (R$)
          </label>
          <input
            id="proposal-monthly-fee"
            type="number"
            min="0"
            step="50"
            value={monthlyFee}
            onChange={(e) =>
              onUpdateDraft({
                proposalMonthlyFee: Math.max(0, Number(e.target.value) || 0),
              })
            }
            className={`${inputClass} font-mono tabular-nums`}
          />
          <p className="mt-1 text-[11px] text-slate-600 dark:text-[#E4E4E7]">
            {monthlyFee > 0
              ? `Recorrência mensal de ${formatCurrencyBRL(monthlyFee)}/mês (dia 05)`
              : 'Sem plano recorrente contratado inicialmente'}
          </p>
        </div>
      </div>

      {pdfError && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-500/15 px-3 py-2 text-xs text-red-700 dark:text-red-200"
        >
          {pdfError}
        </div>
      )}

      {/* Proposal Actions */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            void handleGeneratePdfDirect();
          }}
          disabled={isExportingPdf}
          data-testid="generate-proposal-pdf-btn"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          {isExportingPdf ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Download className="h-3.5 w-3.5" />
          )}
          <span>{isExportingPdf ? 'Gerando PDF...' : 'Gerar Orçamento PDF'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            void handleCopyProposalLink();
          }}
          data-testid="copy-proposal-link-btn"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] hover:border-orange-500 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          {copiedLink ? (
            <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Link2 className="h-3.5 w-3.5" />
          )}
          <span>
            {copiedLink ? 'Link Copiado!' : 'Copiar Link da Proposta Pública'}
          </span>
        </button>

        {whatsappShareUrl ? (
          <a
            href={whatsappShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleShareOnWhatsApp}
            data-testid="share-proposal-whatsapp-btn"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Enviar Proposta no WhatsApp</span>
          </a>
        ) : (
          <button
            type="button"
            disabled
            title="Cadastre um telefone válido no lead para enviar a proposta pelo WhatsApp"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] px-3 py-2 text-xs font-medium text-slate-500 dark:text-[#E4E4E7] opacity-60 cursor-not-allowed whitespace-nowrap"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>WhatsApp (sem telefone)</span>
          </button>
        )}

        <a
          href={publicUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] hover:border-slate-400 dark:hover:border-zinc-500 px-2.5 py-2 text-xs font-medium text-slate-800 dark:text-white transition-colors whitespace-nowrap"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>Abrir Proposta</span>
        </a>

        {onGenerateQuote && (
          <button
            type="button"
            onClick={() => onGenerateQuote(draft)}
            data-testid="open-quotes-editor-btn"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] hover:border-slate-400 dark:hover:border-zinc-500 px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-[#E4E4E7] hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Editor Completo</span>
          </button>
        )}
      </div>

      {/* Contract Status & Autentique Link Panel */}
      <div className="rounded-lg border border-slate-200 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] p-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slate-900 dark:text-white">Status Autentique:</span>
            <select
              aria-label="Status do contrato"
              value={contractStatus}
              onChange={(e) =>
                onUpdateDraft({ contractStatus: e.target.value as ContractStatus })
              }
              className="rounded-md border border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-white focus:border-[#F97316] focus:outline-none cursor-pointer"
            >
              <option value="not_sent" className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">Não enviado</option>
              <option value="awaiting_acceptance" className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">Aguardando Aceite</option>
              <option value="contract_generated" className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">Contrato Gerado / Aguardando Assinatura</option>
              <option value="signed" className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">✅ Contrato Assinado</option>
            </select>
          </div>

          {draft.contractUrl && (
            <div className="flex items-center gap-1.5">
              <a
                href={draft.contractUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="autentique-contract-link-btn"
                className="inline-flex items-center gap-1.5 rounded-md border border-sky-300 dark:border-sky-500/50 bg-sky-50 dark:bg-sky-500/15 hover:bg-sky-100 dark:hover:bg-sky-500/25 px-2.5 py-1 text-xs font-semibold text-sky-800 dark:text-white transition-colors whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5 text-sky-600 dark:text-sky-300" />
                <span>Ver / Assinar Contrato no Autentique</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(draft.contractUrl || '');
                  setCopiedContract(true);
                  window.setTimeout(() => setCopiedContract(false), 1600);
                }}
                title="Copiar link do contrato no Autentique"
                aria-label="Copiar link do contrato"
                className="p-1.5 rounded-md border border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] hover:border-slate-400 dark:hover:border-zinc-500 text-slate-700 dark:text-white cursor-pointer"
              >
                {copiedContract ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          )}
        </div>

        {(draft.clientLegalName || draft.clientTaxId || draft.clientEmail) && (
          <div className="border-t border-slate-200 dark:border-[#2E2E38] pt-2 text-[11px] text-slate-600 dark:text-[#E4E4E7] grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <span className="truncate">
              <strong className="text-slate-900 dark:text-white">Contratante:</strong> {draft.clientLegalName || '—'}
            </span>
            <span className="truncate font-mono tabular-nums">
              <strong className="text-slate-900 dark:text-white font-sans">CPF/CNPJ:</strong>{' '}
              {draft.clientTaxId || '—'}
            </span>
            <span className="truncate">
              <strong className="text-slate-900 dark:text-white">E-mail:</strong> {draft.clientEmail || '—'}
            </span>
            <span className="truncate">
              <strong className="text-slate-900 dark:text-white">Endereço:</strong> {draft.clientAddress || '—'}
            </span>
          </div>
        )}
      </div>

      {/* Offscreen ProposalDocument for 1-click PDF export with clickable approval CTA */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          left: '-99999px',
          top: 0,
          width: '794px',
          pointerEvents: 'none',
          opacity: 1,
          zIndex: -1,
        }}
      >
        <div ref={pdfCaptureRef}>
          <ProposalDocument
            quote={documentQuote}
            logoUrl={logoUrl}
            companyName={companyName}
          />
        </div>
      </div>
    </div>
  );
}
