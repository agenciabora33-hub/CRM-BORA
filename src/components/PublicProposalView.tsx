import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  FileSignature,
  Globe,
  Loader2,
  Lock,
  MessageCircle,
  Server,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Lead } from '../types/crm';
import {
  formatCurrencyBRL,
  normalizeDiagnosticDisplay,
  normalizeExternalUrl,
} from '../utils/crmLogic';
import {
  calculateSetupInstallments,
  findMatchingOfficialPlan,
  formatCpfCnpjMask,
  normalizeContractStatus,
  normalizeProposalScopes,
  OFFICIAL_BORA_PLANS,
  OfficialBoraPlan,
  validateFiscalQualification,
} from '../utils/proposalLogic';
import { BORA_PARTNERS } from '../utils/quoteLogic';

export interface ContractAcceptedPayload {
  clientLegalName: string;
  clientTaxId: string;
  clientEmail: string;
  clientAddress: string;
  documentId: string;
  shortLink: string;
  setupValue?: number;
  monthlyFee?: number;
  proposalScopes?: string[];
}

interface PublicProposalViewProps {
  lead: Lead | null;
  isLoadingRemote: boolean;
  logoUrl: string;
  autoOpenQualification?: boolean;
  onContractGenerated: (lead: Lead, contract: ContractAcceptedPayload) => void;
}

interface AutentiqueApiResponse {
  ok?: boolean;
  documentId?: string;
  shortLink?: string;
  agencyShortLink?: string;
  sandbox?: boolean;
  error?: string;
  missingToken?: boolean;
}

function renderDeliverableLabel(raw: string) {
  const colonIdx = raw.indexOf(':');
  if (colonIdx > 0 && colonIdx < 48) {
    const title = raw.slice(0, colonIdx + 1);
    const desc = raw.slice(colonIdx + 1).trim();
    return (
      <>
        <strong className="font-semibold text-slate-900">{title}</strong>{' '}
        <span className="text-slate-600">{desc}</span>
      </>
    );
  }
  return <span className="font-medium text-slate-900">{raw}</span>;
}

export function PublicProposalView({
  lead,
  isLoadingRemote,
  logoUrl,
  autoOpenQualification = false,
  onContractGenerated,
}: PublicProposalViewProps) {
  const [logoFailed, setLogoFailed] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [clientLegalName, setClientLegalName] = useState('');
  const [clientTaxId, setClientTaxId] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [generatedResult, setGeneratedResult] = useState<ContractAcceptedPayload | null>(null);
  const [selectedPlanOverride, setSelectedPlanOverride] = useState<OfficialBoraPlan | null>(null);
  const hasAutoOpenedRef = useRef(false);

  const resolvedLogoUrl = (logoUrl || '').trim() || '/logo.jpg';

  useEffect(() => {
    setLogoFailed(false);
  }, [resolvedLogoUrl]);

  useEffect(() => {
    if (!lead) return;
    setClientLegalName((prev) => prev || lead.clientLegalName || '');
    setClientTaxId((prev) => prev || (lead.clientTaxId ? formatCpfCnpjMask(lead.clientTaxId) : ''));
    setClientEmail((prev) => prev || lead.clientEmail || '');
    setClientAddress((prev) => prev || lead.clientAddress || '');
  }, [lead]);

  useEffect(() => {
    if (
      autoOpenQualification &&
      lead &&
      !hasAutoOpenedRef.current &&
      !lead.contractUrl &&
      !generatedResult
    ) {
      hasAutoOpenedRef.current = true;
      setIsModalOpen(true);
    }
  }, [autoOpenQualification, lead, generatedResult]);

  // Loading state when opened from a clean browser before Google Sheets sync resolves
  if (!lead && isLoadingRemote) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-8 text-center flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 text-[#F97316] animate-spin" />
          <div className="space-y-1">
            <h1 className="font-display text-lg font-bold text-slate-900">
              Carregando proposta comercial...
            </h1>
            <p className="text-sm text-slate-500">
              Buscando os detalhes personalizados da Agência Bora Digital Strategy.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Not found state
  if (!lead) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl border border-slate-200 bg-white p-8 flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <div className="h-10 px-2.5 py-1 rounded-lg bg-black flex items-center justify-center shrink-0">
              {!logoFailed ? (
                <img
                  src={resolvedLogoUrl}
                  alt="Agência Bora Digital Strategy"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="h-7 w-auto object-contain"
                />
              ) : (
                <span className="font-display font-extrabold text-sm text-white">
                  bora<span className="text-[#F97316]">&gt;&gt;</span>
                </span>
              )}
            </div>
            <span className="font-display text-base font-bold text-slate-900">
              Agência Bora Digital Strategy
            </span>
          </div>

          <div className="space-y-2">
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Proposta não localizada
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Não encontramos uma proposta ativa para este endereço ou o link foi digitado incompleto. Fale diretamente com nossa equipe comercial para receber o link atualizado.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href={`https://wa.me/${BORA_PARTNERS.claudio.whatsappDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] hover:bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Falar com Cláudio · {BORA_PARTNERS.claudio.phoneDisplay}</span>
            </a>
            <a
              href={`https://wa.me/${BORA_PARTNERS.elizandra.whatsappDigits}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Elizandra · {BORA_PARTNERS.elizandra.phoneDisplay}</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  const scopes = selectedPlanOverride
    ? [...selectedPlanOverride.deliverables]
    : normalizeProposalScopes(lead.proposalScopes);
  const setupValue = selectedPlanOverride
    ? selectedPlanOverride.setupValue
    : Math.max(0, Number(lead.estimatedValue) || 0);
  const monthlyFee = selectedPlanOverride
    ? selectedPlanOverride.monthlyFee
    : Math.max(0, Number(lead.proposalMonthlyFee) || 0);
  const matchedPlan = findMatchingOfficialPlan(setupValue, monthlyFee);
  const installments = calculateSetupInstallments(setupValue);
  const prototypeLink = normalizeExternalUrl(lead.prototypeUrl || '');
  const diagnosticLabel = normalizeDiagnosticDisplay(lead.websiteOrSocial || '');
  const activeContractStatus = normalizeContractStatus(lead.contractStatus);

  const effectiveContractUrl = generatedResult?.shortLink || lead.contractUrl || '';
  const effectiveLegalName = generatedResult?.clientLegalName || lead.clientLegalName || '';
  const effectiveTaxId = generatedResult?.clientTaxId || lead.clientTaxId || '';
  const effectiveEmail = generatedResult?.clientEmail || lead.clientEmail || '';
  const showSuccessScreen = Boolean(effectiveContractUrl);

  const handleOpenQualificationModal = () => {
    setSubmitError(null);
    setFieldErrors({});
    setIsModalOpen(true);
  };

  const handleSubmitQualification = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const validation = validateFiscalQualification({
      clientLegalName,
      clientTaxId,
      clientEmail,
      clientAddress,
    });

    if (!validation.valid) {
      setFieldErrors(validation.errors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/autentique-contract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leadId: lead.id,
          companyName: lead.companyName,
          clientLegalName: clientLegalName.trim(),
          clientTaxId: clientTaxId.trim(),
          clientEmail: clientEmail.trim(),
          clientAddress: clientAddress.trim(),
          scopeItems: scopes,
          scopeNotes: lead.proposalScopeNotes || '',
          setupValue,
          monthlyFee,
        }),
      });

      const json = (await response.json()) as AutentiqueApiResponse;

      if (!response.ok || !json.ok || !json.shortLink || !json.documentId) {
        throw new Error(
          json.error || 'Não foi possível gerar o contrato no Autentique neste momento.'
        );
      }

      const resultPayload: ContractAcceptedPayload = {
        clientLegalName: clientLegalName.trim(),
        clientTaxId: clientTaxId.trim(),
        clientEmail: clientEmail.trim(),
        clientAddress: clientAddress.trim(),
        documentId: json.documentId,
        shortLink: json.shortLink,
        setupValue,
        monthlyFee,
        proposalScopes: scopes,
      };

      onContractGenerated(lead, resultPayload);
      setGeneratedResult(resultPayload);
      setIsModalOpen(false);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Erro inesperado ao gerar contrato digital.';
      setSubmitError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 px-2.5 py-1 rounded-lg bg-black flex items-center justify-center shrink-0">
              {!logoFailed ? (
                <img
                  src={resolvedLogoUrl}
                  alt="Agência Bora Digital Strategy"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="h-6 w-auto max-w-[100px] object-contain"
                />
              ) : (
                <span className="font-display font-extrabold text-sm tracking-tight text-white">
                  bora<span className="text-[#F97316]">&gt;&gt;</span>
                </span>
              )}
            </div>
            <span className="font-display font-bold text-sm sm:text-base tracking-tight text-slate-900 whitespace-nowrap">
              <span className="sm:hidden">Bora Digital</span>
              <span className="hidden sm:inline">Agência Bora Digital Strategy</span>
            </span>
          </div>

          <nav
            aria-label="Navegação da proposta"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a href="#escopo" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Escopo
            </a>
            <a href="#investimento" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Investimento
            </a>
            <a href="#garantias" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Condições
            </a>
          </nav>

          <div className="shrink-0">
            {showSuccessScreen ? (
              <a
                href={effectiveContractUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <FileSignature className="h-4 w-4" />
                <span>Assinar Contrato</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={handleOpenQualificationModal}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] px-3 sm:px-3.5 py-2 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="sm:hidden">Aceitar Proposta</span>
                <span className="hidden sm:inline">Aceitar e Gerar Contrato</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col gap-10">
        {/* Layer 4: Immediate Signing Screen once Contract is Generated */}
        {showSuccessScreen && (
          <section
            data-testid="contract-success-screen"
            aria-label="Contrato gerado para assinatura"
            className="rounded-2xl border border-emerald-200 bg-white p-6 sm:p-8 flex flex-col gap-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="h-11 w-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-emerald-700">
                    {activeContractStatus === 'signed'
                      ? 'Contrato Assinado'
                      : 'Proposta Aceita · Contrato Disponível no Autentique'}
                  </p>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight text-balance">
                    Seu contrato digital está pronto para assinatura
                  </h1>
                  <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                    O contrato oficial de prestação de serviços foi gerado em PDF e enviado para assinatura eletrônica na plataforma Autentique. Uma cópia do link também foi encaminhada para{' '}
                    <strong className="text-slate-900">{effectiveEmail || 'seu e-mail cadastrado'}</strong>.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-b border-slate-100 py-4 text-sm">
              <div>
                <span className="block text-xs text-slate-500">Contratante</span>
                <span className="font-semibold text-slate-900">{effectiveLegalName || lead.companyName}</span>
              </div>
              <div>
                <span className="block text-xs text-slate-500">CPF / CNPJ</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {effectiveTaxId || 'Registrado no contrato'}
                </span>
              </div>
              <div>
                <span className="block text-xs text-slate-500">Setup + Entrega</span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatCurrencyBRL(setupValue)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={effectiveContractUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="sign-contract-now-btn"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-6 py-3.5 text-sm sm:text-base font-bold text-white transition-colors"
              >
                <span>✍️ Assinar Contrato Agora (Autentique)</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </a>

              {prototypeLink && (
                <a
                  href={prototypeLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-5 py-3.5 text-sm font-semibold text-slate-800 transition-colors"
                >
                  <Eye className="h-4 w-4 text-slate-600" />
                  <span>Visualizar Protótipo do Site</span>
                </a>
              )}
            </div>
          </section>
        )}

        {/* Hero Proposal Header */}
        <section className="rounded-2xl bg-[#0F172A] text-white p-6 sm:p-10 flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <span>Agência Bora Digital Strategy</span>
            <span aria-hidden="true">·</span>
            <span>CNPJ 33.630.895/0001-05</span>
            <span aria-hidden="true">·</span>
            <span>{lead.niche || 'Presença Digital & Conversão'}</span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-8 space-y-3">
              <h1
                style={{ fontSize: 'clamp(1.85rem, 3.6vw, 2.75rem)' }}
                className="font-display font-bold leading-tight tracking-tight text-white text-balance"
              >
                Proposta Comercial para {lead.companyName}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                Preparada para <strong className="text-white">{lead.contactName || lead.companyName}</strong>. Estrutura digital completa orientada à geração de contatos qualificados no Google, Google Maps e WhatsApp.
              </p>
            </div>

            <div className="lg:col-span-4 rounded-xl bg-slate-800/70 border border-slate-700 p-4 flex flex-col gap-1">
              <span className="text-xs text-slate-400">Investimento Único (Setup)</span>
              <span className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white">
                {formatCurrencyBRL(setupValue)}
              </span>
              <span className="text-xs font-mono tabular-nums font-semibold text-orange-300">
                2x de {formatCurrencyBRL(installments.entry50)}
              </span>
              <span className="text-[11px] text-slate-300">
                50% na aprovação • 50% na entrega
              </span>
            </div>
          </div>

          {diagnosticLabel && (
            <div className="rounded-xl bg-slate-900/70 border border-slate-800 px-4 py-3 text-sm text-slate-200">
              <span className="text-xs font-semibold text-orange-300 block mb-0.5">
                Diagnóstico Comercial Identificado
              </span>
              <span>{diagnosticLabel}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {!showSuccessScreen && (
              <button
                type="button"
                onClick={handleOpenQualificationModal}
                data-testid="accept-proposal-cta"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] px-5 sm:px-6 py-3.5 text-sm sm:text-base font-bold text-white transition-colors cursor-pointer"
              >
                <span>✅ Aceitar Proposta e Gerar Contrato</span>
              </button>
            )}

            {prototypeLink && (
              <a
                href={prototypeLink}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="public-prototype-link"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-800/80 hover:bg-slate-800 px-5 py-3.5 text-sm font-semibold text-white transition-colors"
              >
                <span>👀 Visualizar Protótipo / Rascunho do Site</span>
              </a>
            )}
          </div>
        </section>

        {/* Official Plans Selector / Comparison */}
        {!showSuccessScreen && (
          <section aria-label="Planos Oficiais Bora Digital Strategy" className="flex flex-col gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                Opções de Planos Bora Digital Strategy
              </h2>
              <p className="text-sm text-slate-600">
                Você pode seguir com o plano recomendado para {lead.companyName} ou alternar entre os 3 formatos oficiais abaixo antes de gerar o contrato.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
              {OFFICIAL_BORA_PLANS.map((plan) => {
                const isActive = matchedPlan?.id === plan.id;
                const planSplit = calculateSetupInstallments(plan.setupValue);
                return (
                  <div
                    key={plan.id}
                    data-testid={`public-plan-card-${plan.id}`}
                    className={`rounded-2xl border bg-white p-5 flex flex-col justify-between gap-4 transition-colors ${
                      isActive
                        ? 'border-[#F97316] ring-2 ring-[#F97316]/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#F97316]">
                          {plan.optionLabel} · {plan.shortName}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                            isActive
                              ? 'bg-orange-100 text-orange-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isActive ? 'Selecionado' : plan.badge}
                        </span>
                      </div>

                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
                          {plan.title}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {plan.subtitle}
                        </p>
                      </div>

                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-500">
                            Setup Inicial
                          </span>
                          <span className="font-mono tabular-nums text-lg font-bold text-slate-900">
                            {formatCurrencyBRL(plan.setupValue)}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-orange-700 font-semibold">
                          2x de {formatCurrencyBRL(planSplit.entry50)} (50% aprov. + 50% entrega)
                        </div>
                        <div className="pt-1.5 border-t border-slate-200 flex items-baseline justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-500">
                            Manutenção & Gestão
                          </span>
                          <span className="font-mono tabular-nums text-sm font-bold text-emerald-700">
                            {formatCurrencyBRL(plan.monthlyFee)}/mês
                          </span>
                        </div>
                      </div>

                      <ul className="space-y-1.5 text-xs">
                        {plan.deliverables.map((del) => (
                          <li key={del} className="flex items-start gap-2">
                            <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span className="leading-snug">{renderDeliverableLabel(del)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedPlanOverride(plan)}
                      className={`w-full py-2.5 px-3 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#0F172A] text-white'
                          : 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      {isActive ? '✓ Plano Selecionado na Proposta' : `Selecionar ${plan.optionLabel}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Scope Section */}
        <section id="escopo" className="flex flex-col gap-5">
          <div className="space-y-1">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Escopo dos Serviços Contratados
            </h2>
            <p className="text-sm text-slate-600">
              {matchedPlan
                ? `${matchedPlan.optionLabel} · ${matchedPlan.fullTitle} — ${matchedPlan.subtitle}`
                : `Entregáveis técnicos incluídos na implantação do projeto digital de ${lead.companyName}.`}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
            {scopes.map((item, idx) => (
              <div key={item} className="p-5 flex items-start gap-3.5">
                <span className="font-mono tabular-nums text-sm font-bold text-emerald-600 shrink-0 pt-0.5">
                  ✔
                </span>
                <div className="text-sm leading-relaxed">
                  <span className="font-mono text-xs text-slate-400 mr-2">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  {renderDeliverableLabel(item)}
                </div>
              </div>
            ))}

            {lead.proposalScopeNotes && (
              <div className="p-5 bg-slate-50/70">
                <span className="block text-xs font-semibold text-slate-500 mb-1">
                  Observações Específicas Combinadas
                </span>
                <p className="text-sm text-slate-700 leading-relaxed">{lead.proposalScopeNotes}</p>
              </div>
            )}

            {/* Included Infrastructure Benefits */}
            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/40">
              <div className="flex items-start gap-3">
                <Globe className="h-5 w-5 text-[#F97316] shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Domínio .com.br gratuito no 1º ano
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                    Registro oficial via Registro.br sem custo adicional nos primeiros 12 meses de vigência.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Server className="h-5 w-5 text-[#F97316] shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">
                    Hospedagem de alta velocidade na Vercel
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                    Infraestrutura cloud global com certificado SSL, alta disponibilidade e carregamento rápido no celular.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Investment Breakdown */}
        <section id="investimento" className="flex flex-col gap-5">
          <div className="space-y-1">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Investimento & Condições de Pagamento
            </h2>
            <p className="text-sm text-slate-600">
              Valores transparentes com divisão equilibrada entre aprovação da proposta e entrega publicada.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            <div className="md:col-span-7 rounded-2xl border-2 border-slate-900 bg-white p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Investimento Único (Setup)
                </span>
                <div className="font-mono tabular-nums text-3xl sm:text-4xl font-bold text-slate-900">
                  {formatCurrencyBRL(setupValue)}
                </div>
                <div
                  data-testid="public-setup-split-box"
                  className="rounded-xl bg-orange-50 border border-orange-200 px-4 py-3 flex flex-col gap-0.5"
                >
                  <span className="font-mono tabular-nums text-base sm:text-lg font-bold text-orange-700">
                    2x de {formatCurrencyBRL(installments.entry50)}
                  </span>
                  <span className="text-xs font-medium text-slate-700">
                    50% na aprovação da proposta • 50% na entrega do projeto
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-4">
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <span className="block text-xs text-slate-500">1ª Parcela · Aprovação (50%)</span>
                  <span className="font-mono tabular-nums text-lg font-bold text-slate-900 mt-0.5 block">
                    {formatCurrencyBRL(installments.entry50)}
                  </span>
                  <span className="text-xs text-slate-600">Na aprovação / assinatura do contrato</span>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <span className="block text-xs text-slate-500">2ª Parcela · Entrega (50%)</span>
                  <span className="font-mono tabular-nums text-lg font-bold text-slate-900 mt-0.5 block">
                    {formatCurrencyBRL(installments.delivery50)}
                  </span>
                  <span className="text-xs text-slate-600">Na entrega / publicação do projeto</span>
                </div>
              </div>
            </div>

            <div className="md:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Manutenção & Gestão Mensal
                </span>
                {monthlyFee > 0 ? (
                  <>
                    <div className="font-mono tabular-nums text-3xl font-bold text-emerald-700 pt-1">
                      {formatCurrencyBRL(monthlyFee)}
                      <span className="text-sm font-normal text-slate-500">/mês</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed pt-1">
                      Vencimento mensal todo dia 05, após a entrega e publicação do projeto.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="font-display text-lg font-bold text-slate-900 pt-1">
                      Sem plano recorrente contratado inicialmente
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Eventuais solicitações de alterações pontuais após a entrega seguem o valor avulso de R$ 50,00 por solicitação mediante aprovação prévia.
                    </p>
                  </>
                )}
              </div>

              <div className="border-t border-slate-100 pt-3 text-xs text-slate-500">
                Prazo estimado de entrega: <strong className="text-slate-800">15 dias úteis</strong> após entrada e envio dos materiais.
              </div>
            </div>
          </div>
        </section>

        {/* Terms & Final Conversion Anchor */}
        <section id="garantias" className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 flex flex-col gap-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div className="space-y-1">
              <h3 className="font-display font-bold text-slate-900">01. Validação Garantida</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Após a apresentação do projeto finalizado, você tem 5 dias úteis para revisar e solicitar ajustes finais de implantação antes da aprovação.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-display font-bold text-slate-900">02. Propriedade Plena</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Após a quitação integral do setup inicial, a empresa contratante passa a deter o direito de uso pleno do projeto desenvolvido.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-display font-bold text-slate-900">03. Assinatura Digital Segura</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Contrato formal emitido em PDF e assinado eletronicamente via Autentique, com validade jurídica conforme a Lei nº 14.063/2020.
              </p>
            </div>
          </div>

          {!showSuccessScreen && (
            <div className="border-t border-slate-100 pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-0.5">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Pronto para iniciar o projeto da {lead.companyName}?
                </h3>
                <p className="text-xs text-slate-600">
                  Clique ao lado para informar os dados cadastrais e gerar o contrato oficial na hora.
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenQualificationModal}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] px-6 py-3.5 text-sm font-bold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>✅ Aceitar Proposta e Gerar Contrato</span>
              </button>
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-slate-500 text-center md:text-left">
          <span>
            Agência Bora Digital Strategy · CNPJ 33.630.895/0001-05 · Rua Alfredo Chaves, 1025, Sala 01 · Caxias do Sul/RS
          </span>
          <span className="font-mono tabular-nums flex flex-wrap items-center justify-center gap-x-2 gap-y-1 shrink-0">
            <span className="whitespace-nowrap">Cláudio {BORA_PARTNERS.claudio.phoneDisplay}</span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">Elizandra {BORA_PARTNERS.elizandra.phoneDisplay}</span>
          </span>
        </div>
      </footer>

      {/* Contract Qualification Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="qualification-modal-title"
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-[#F97316]" />
                <h2
                  id="qualification-modal-title"
                  className="font-display text-lg font-bold text-slate-900"
                >
                  Dados para Emissão do Contrato
                </h2>
              </div>
              <button
                type="button"
                onClick={() => !isSubmitting && setIsModalOpen(false)}
                aria-label="Fechar formulário de contrato"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitQualification} className="p-6 overflow-y-auto flex flex-col gap-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Preencha os dados do contratante abaixo para gerarmos o contrato oficial em PDF e enviarmos automaticamente para sua assinatura digital no Autentique.
              </p>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-3 flex items-start gap-2.5 text-xs text-red-800"
                >
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              <div>
                <label htmlFor="fiscal-legal-name" className="block text-xs font-semibold text-slate-800 mb-1">
                  Razão Social / Nome Completo <span className="text-red-500">*</span>
                </label>
                <input
                  id="fiscal-legal-name"
                  type="text"
                  required
                  value={clientLegalName}
                  onChange={(e) => setClientLegalName(e.target.value)}
                  placeholder={`Ex: ${lead.companyName} Ltda`}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#F97316] focus:outline-none"
                />
                {fieldErrors.clientLegalName && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.clientLegalName}</p>
                )}
              </div>

              <div>
                <label htmlFor="fiscal-tax-id" className="block text-xs font-semibold text-slate-800 mb-1">
                  CPF ou CNPJ <span className="text-red-500">*</span>
                </label>
                <input
                  id="fiscal-tax-id"
                  type="text"
                  required
                  inputMode="numeric"
                  value={clientTaxId}
                  onChange={(e) => setClientTaxId(formatCpfCnpjMask(e.target.value))}
                  placeholder="000.000.000-00 ou 00.000.000/0000-00"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-[#F97316] focus:outline-none"
                />
                {fieldErrors.clientTaxId && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.clientTaxId}</p>
                )}
              </div>

              <div>
                <label htmlFor="fiscal-email" className="block text-xs font-semibold text-slate-800 mb-1">
                  E-mail para recebimento e assinatura <span className="text-red-500">*</span>
                </label>
                <input
                  id="fiscal-email"
                  type="email"
                  required
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="contato@empresa.com.br"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#F97316] focus:outline-none"
                />
                {fieldErrors.clientEmail && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.clientEmail}</p>
                )}
              </div>

              <div>
                <label htmlFor="fiscal-address" className="block text-xs font-semibold text-slate-800 mb-1">
                  Endereço Completo (Rua, Número, Bairro, Cidade/UF, CEP) <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="fiscal-address"
                  rows={2}
                  required
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  placeholder="Ex: Rua Júlio de Castilhos, nº 1250, Centro, Caxias do Sul/RS, CEP 95010-000"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#F97316] focus:outline-none resize-none"
                />
                {fieldErrors.clientAddress && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.clientAddress}</p>
                )}
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-500 bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2">
                <Lock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span>
                  Seus dados são utilizados exclusivamente para geração do contrato via Autentique (Lei nº 14.063/2020).
                </span>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  data-testid="confirm-generate-contract-btn"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-xs sm:text-sm font-bold text-white cursor-pointer transition-colors"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Gerando contrato no Autentique...</span>
                    </>
                  ) : (
                    <span>✍️ Confirmar Dados e Gerar Contrato</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
