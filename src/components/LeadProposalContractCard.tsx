import { useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileSignature,
  Link2,
  MessageCircle,
} from 'lucide-react';
import { ContractStatus, Lead } from '../types/crm';
import { formatCurrencyBRL } from '../utils/crmLogic';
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

interface LeadProposalContractCardProps {
  draft: Lead;
  onUpdateDraft: (patch: Partial<Lead>) => void;
  onSaveImmediate: (nextLead: Lead, toastLabel: string) => void;
}

export function LeadProposalContractCard({
  draft,
  onUpdateDraft,
  onSaveImmediate,
}: LeadProposalContractCardProps) {
  const [copiedLink, setCopiedLink] = useState(false);

  const selectedScopes = normalizeProposalScopes(draft.proposalScopes);
  const setupValue = Math.max(0, Number(draft.estimatedValue) || 0);
  const monthlyFee = Math.max(0, Number(draft.proposalMonthlyFee) || 0);
  const installments = calculateSetupInstallments(setupValue);
  const matchedPlan = findMatchingOfficialPlan(setupValue, monthlyFee);
  const contractStatus = normalizeContractStatus(draft.contractStatus);
  const statusMeta = CONTRACT_STATUS_META[contractStatus];
  const publicUrl = buildPublicProposalUrl(draft.id);
  const whatsappShareUrl = buildProposalWhatsAppShareUrl(draft, publicUrl);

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
    'w-full rounded-md border border-zinc-800 bg-[#111114] px-2.5 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-orange-500 focus:outline-none';
  const labelClass = 'block text-[11px] font-medium text-zinc-300 mb-0.5 truncate';

  return (
    <div
      data-testid="lead-proposal-contract-card"
      className="rounded-xl border border-indigo-500/35 bg-[#09090B] p-3.5 flex flex-col gap-3 shrink-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileSignature className="h-4 w-4 text-indigo-400 shrink-0" />
          <span className="text-xs font-bold text-zinc-100 uppercase tracking-wider truncate">
            Proposta Comercial & Contrato
          </span>
        </div>
        <span
          data-testid="lead-contract-status-badge"
          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-semibold whitespace-nowrap ${statusMeta.badgeClass}`}
        >
          {statusMeta.label}
        </span>
      </div>

      {/* 1-Click Official Plans Selector */}
      <div className="flex flex-col gap-1.5">
        <span className={labelClass}>Planos Oficiais Bora (1 clique para aplicar)</span>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
          {OFFICIAL_BORA_PLANS.map((plan) => {
            const isSelected = matchedPlan?.id === plan.id;
            return (
              <button
                key={plan.id}
                type="button"
                data-testid={`select-official-plan-${plan.id}`}
                onClick={() => handleSelectOfficialPlan(plan)}
                className={`text-left rounded-lg border p-2 transition-colors cursor-pointer flex flex-col justify-between gap-1 ${
                  isSelected
                    ? 'border-orange-500 bg-orange-500/15 text-white'
                    : 'border-zinc-800 bg-[#111114] text-zinc-300 hover:border-zinc-700 hover:bg-[#18181B]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-orange-400">
                      {plan.optionLabel}
                    </span>
                    <span className="text-[10px] font-medium text-zinc-400 truncate">
                      {plan.badge}
                    </span>
                  </div>
                  <div className="text-xs font-bold text-zinc-100 leading-tight mt-0.5">
                    {plan.shortName}
                  </div>
                  <div className="text-[10px] text-zinc-400 leading-snug line-clamp-2 mt-0.5">
                    {plan.title}
                  </div>
                </div>
                <div className="pt-1 border-t border-zinc-800/80 font-mono tabular-nums text-[11px]">
                  <div className="font-bold text-zinc-100">
                    {formatCurrencyBRL(plan.setupValue)}
                  </div>
                  <div className="text-[10px] text-emerald-400">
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
                className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer transition-colors select-none ${
                  checked
                    ? 'border-orange-500/50 bg-orange-500/10 text-zinc-100'
                    : 'border-zinc-800 bg-[#111114] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => handleToggleScope(scope)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-zinc-700 bg-[#09090B] accent-[#F97316] shrink-0 cursor-pointer"
                />
                <span className="leading-snug">{scope}</span>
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
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
            className="mt-1 text-[11px] font-mono tabular-nums text-orange-300/95 leading-snug"
          >
            2x de {formatCurrencyBRL(installments.entry50)} — 50% na aprovação e 50% na entrega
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
          <p className="mt-1 text-[11px] text-zinc-400">
            {monthlyFee > 0
              ? `Recorrência mensal de ${formatCurrencyBRL(monthlyFee)}/mês (dia 05)`
              : 'Sem plano recorrente contratado inicialmente'}
          </p>
        </div>
      </div>

      {/* Proposal Sharing Actions */}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            void handleCopyProposalLink();
          }}
          data-testid="copy-proposal-link-btn"
          className="inline-flex items-center gap-1.5 rounded-lg border border-orange-500/45 bg-[#F97316] hover:bg-[#EA580C] px-3 py-2 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
          <span>
            {copiedLink ? 'Link da Proposta Copiado!' : 'Gerar / Copiar Link da Proposta'}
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#18181B] px-3 py-2 text-xs font-medium text-zinc-500 cursor-not-allowed whitespace-nowrap"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            <span>Enviar Proposta no WhatsApp (sem telefone)</span>
          </button>
        )}

        <a
          href={publicUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#18181B] hover:bg-zinc-800 px-2.5 py-2 text-xs font-medium text-zinc-300 hover:text-white transition-colors whitespace-nowrap"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>Abrir Link</span>
        </a>
      </div>

      {/* Contract Status & Autentique Link Panel */}
      <div className="rounded-lg border border-zinc-800 bg-[#111114] p-2.5 flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-zinc-300">Status do Contrato:</span>
            <select
              aria-label="Status do contrato"
              value={contractStatus}
              onChange={(e) =>
                onUpdateDraft({ contractStatus: e.target.value as ContractStatus })
              }
              className="rounded border border-zinc-800 bg-[#09090B] px-2 py-1 text-[11px] font-medium text-zinc-100 focus:border-orange-500 focus:outline-none cursor-pointer"
            >
              <option value="not_sent">Não enviado</option>
              <option value="awaiting_acceptance">Aguardando Aceite</option>
              <option value="contract_generated">Contrato Gerado / Aguardando Assinatura</option>
              <option value="signed">✅ Contrato Assinado</option>
            </select>
          </div>

          {draft.contractUrl && (
            <div className="flex items-center gap-1.5">
              <a
                href={draft.contractUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="autentique-contract-link-btn"
                className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/45 bg-sky-500/15 hover:bg-sky-500/25 px-2.5 py-1 text-xs font-semibold text-sky-200 transition-colors whitespace-nowrap"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Ver / Assinar Contrato no Autentique</span>
              </a>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(draft.contractUrl || '');
                }}
                title="Copiar link do contrato no Autentique"
                aria-label="Copiar link do contrato"
                className="p-1.5 rounded-md border border-zinc-800 bg-[#18181B] hover:bg-zinc-800 text-zinc-300 cursor-pointer"
              >
                <Copy className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        {(draft.clientLegalName || draft.clientTaxId || draft.clientEmail) && (
          <div className="border-t border-zinc-800/80 pt-2 text-[11px] text-zinc-400 grid grid-cols-1 sm:grid-cols-2 gap-1">
            <span className="truncate">
              <strong className="text-zinc-300">Contratante:</strong> {draft.clientLegalName || '—'}
            </span>
            <span className="truncate font-mono">
              <strong className="text-zinc-300 font-sans">CPF/CNPJ:</strong>{' '}
              {draft.clientTaxId || '—'}
            </span>
            <span className="truncate">
              <strong className="text-zinc-300">E-mail:</strong> {draft.clientEmail || '—'}
            </span>
            <span className="truncate">
              <strong className="text-zinc-300">Endereço:</strong> {draft.clientAddress || '—'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
