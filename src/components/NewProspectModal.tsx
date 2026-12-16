import { useEffect, useRef, useState } from 'react';
import { Check, Plus, Sparkles, X } from 'lucide-react';
import { LEAD_STATUSES, LeadStatus } from '../types/crm';
import {
  buildNicheCatalog,
  detectDigitalPresenceTarget,
  DigitalUrlFieldTarget,
  formatPhoneMaskBR,
  getTodayIsoDate,
  loadCustomNichesFromStorage,
  NEW_PROSPECT_DIAGNOSTIC_TAGS,
  NEW_PROSPECT_VALUE_SHORTCUTS,
  parseDiagnosticValue,
  saveCustomNicheToStorage,
  toggleDiagnosticTag,
} from '../utils/crmLogic';
import { NewLeadInput } from '../hooks/useCrmStore';

interface NewProspectModalProps {
  isOpen: boolean;
  defaultOwner: string;
  defaultStatus: LeadStatus;
  teamMembers: [string, string];
  existingNiches?: string[];
  onClose: () => void;
  onCreate: (input: NewLeadInput) => void;
}

const ADD_NEW_NICHE_OPTION = '__add_new__';

export function NewProspectModal({
  isOpen,
  defaultOwner,
  defaultStatus,
  teamMembers,
  existingNiches = [],
  onClose,
  onCreate,
}: NewProspectModalProps) {
  // Keep all hooks unconditional at the top
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [websiteOrSocial, setWebsiteOrSocial] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [googleBusinessUrl, setGoogleBusinessUrl] = useState('');
  const [instagramUrl, setInstagramUrl] = useState('');
  const [socialOrOtherUrl, setSocialOrOtherUrl] = useState('');
  const [niche, setNiche] = useState('');
  const [customNiches, setCustomNiches] = useState<string[]>(() => loadCustomNichesFromStorage());
  const [isAddingNiche, setIsAddingNiche] = useState(false);
  const [newNicheDraft, setNewNicheDraft] = useState('');
  const [status, setStatus] = useState<LeadStatus>(defaultStatus);
  const [owner, setOwner] = useState(defaultOwner);
  const [estimatedValue, setEstimatedValue] = useState('');
  const [nextReturnDate, setNextReturnDate] = useState('');
  const [nextReturnTime, setNextReturnTime] = useState('');
  const [followUpOwner, setFollowUpOwner] = useState(defaultOwner);
  const [notes, setNotes] = useState('');
  const [autoMoveHint, setAutoMoveHint] = useState('');
  const [error, setError] = useState('');

  const companyInputRef = useRef<HTMLInputElement>(null);
  const newNicheInputRef = useRef<HTMLInputElement>(null);
  const autoHintTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStatus(defaultStatus);
      setOwner(defaultOwner);
      setFollowUpOwner(defaultOwner);
      setCustomNiches(loadCustomNichesFromStorage());
      setIsAddingNiche(false);
      setNewNicheDraft('');
      setAutoMoveHint('');
      setError('');
      window.setTimeout(() => {
        companyInputRef.current?.focus();
      }, 40);
    }
  }, [defaultOwner, defaultStatus, isOpen]);

  useEffect(() => {
    if (isAddingNiche) {
      window.setTimeout(() => {
        newNicheInputRef.current?.focus();
      }, 20);
    }
  }, [isAddingNiche]);

  useEffect(() => {
    return () => {
      if (autoHintTimerRef.current) {
        window.clearTimeout(autoHintTimerRef.current);
      }
    };
  }, []);

  if (!isOpen) return null;

  const nicheOptions = buildNicheCatalog(
    [...existingNiches, ...(niche ? [niche] : [])],
    customNiches
  );
  const { selectedTags } = parseDiagnosticValue(websiteOrSocial, NEW_PROSPECT_DIAGNOSTIC_TAGS);

  const showHint = (message: string) => {
    setAutoMoveHint(message);
    if (autoHintTimerRef.current) {
      window.clearTimeout(autoHintTimerRef.current);
    }
    autoHintTimerRef.current = window.setTimeout(() => {
      setAutoMoveHint('');
    }, 2600);
  };

  const resetForNext = () => {
    setCompanyName('');
    setPhone('');
    setContactName('');
    setWebsiteOrSocial('');
    setWebsiteUrl('');
    setGoogleBusinessUrl('');
    setInstagramUrl('');
    setSocialOrOtherUrl('');
    setNiche('');
    setIsAddingNiche(false);
    setNewNicheDraft('');
    setEstimatedValue('');
    setNextReturnDate('');
    setNextReturnTime('');
    setFollowUpOwner(defaultOwner);
    setNotes('');
    setAutoMoveHint('');
    setError('');
    window.setTimeout(() => {
      companyInputRef.current?.focus();
    }, 30);
  };

  const handleSmartUrlChange = (
    sourceField: DigitalUrlFieldTarget | 'otherSocialUrl',
    rawValue: string
  ) => {
    const detected = detectDigitalPresenceTarget(rawValue);
    const trimmed = rawValue.trim();

    if (detected && detected !== sourceField) {
      if (sourceField === 'websiteUrl') setWebsiteUrl('');
      if (sourceField === 'googleBusinessUrl') setGoogleBusinessUrl('');
      if (sourceField === 'instagramUrl') setInstagramUrl('');
      if (sourceField === 'facebookUrl' || sourceField === 'otherSocialUrl') {
        setSocialOrOtherUrl('');
      }

      if (detected === 'instagramUrl') {
        setInstagramUrl(trimmed);
        showHint('Movido para Instagram');
        return;
      }
      if (detected === 'googleBusinessUrl') {
        setGoogleBusinessUrl(trimmed);
        showHint('Movido para Google Meu Negócio');
        return;
      }
      if (detected === 'facebookUrl') {
        setSocialOrOtherUrl(trimmed);
        showHint('Movido para Facebook / Outras mídias');
        return;
      }
    }

    if (sourceField === 'websiteUrl') setWebsiteUrl(rawValue);
    else if (sourceField === 'googleBusinessUrl') setGoogleBusinessUrl(rawValue);
    else if (sourceField === 'instagramUrl') setInstagramUrl(rawValue);
    else setSocialOrOtherUrl(rawValue);
  };

  const handleConfirmAddNiche = () => {
    const clean = newNicheDraft.trim();
    if (!clean) {
      setIsAddingNiche(false);
      return;
    }
    const updated = saveCustomNicheToStorage(clean);
    setCustomNiches(updated);
    setNiche(clean);
    setNewNicheDraft('');
    setIsAddingNiche(false);
  };

  const handleSave = (keepOpen: boolean) => {
    if (!companyName.trim()) {
      setError('Informe o nome da empresa para cadastrar o prospect.');
      companyInputRef.current?.focus();
      return;
    }

    const socialTrimmed = socialOrOtherUrl.trim();
    const isFacebookLink = detectDigitalPresenceTarget(socialTrimmed) === 'facebookUrl';
    const isMeetingStage = status === 'Agendados' || status === 'Proposta Enviada';

    onCreate({
      companyName,
      phone,
      contactName,
      websiteOrSocial,
      websiteUrl,
      googleBusinessUrl,
      instagramUrl,
      facebookUrl: isFacebookLink ? socialTrimmed : '',
      otherSocialUrl: isFacebookLink ? '' : socialTrimmed,
      niche,
      status,
      owner,
      estimatedValue: Number(estimatedValue) || 0,
      nextFollowUp: isMeetingStage ? nextReturnDate : '',
      nextCallDate: isMeetingStage ? '' : nextReturnDate,
      nextCallTime: nextReturnTime,
      followUpOwner,
      notes,
    });

    if (keepOpen) {
      resetForNext();
    } else {
      resetForNext();
      onClose();
    }
  };

  const setQuickReturnOffset = (days: number) => {
    const target = new Date();
    target.setDate(target.getDate() + days);
    setNextReturnDate(getTodayIsoDate(target));
  };

  const todayIso = getTodayIsoDate();
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowIso = getTodayIsoDate(tomorrowDate);

  const labelClass = 'block text-xs font-semibold text-slate-800 dark:text-white mb-1 truncate';
  const inputClass =
    'w-full rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-[#F9FAFB] dark:bg-[#0D0D12] px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:border-[#F97316] focus:outline-none';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-prospect-title"
      data-testid="new-prospect-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 dark:bg-black/80 backdrop-blur-[2px] p-3 sm:p-4"
    >
      <div className="bg-white dark:bg-[#15151B] border border-slate-200 dark:border-[#2E2E38] rounded-xl shadow-2xl w-full max-w-2xl max-h-[95vh] flex flex-col overflow-hidden text-slate-900 dark:text-white transition-colors duration-200">
        {/* Compact Modal Header */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 id="new-prospect-title" className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white">
              Novo Prospect
            </h2>
            <p className="text-[11px] text-slate-600 dark:text-zinc-300">
              Cadastro ágil de alta velocidade para prospecção ativa.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal Novo Prospect"
            className="p-1.5 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] text-slate-700 dark:text-white hover:border-slate-400 dark:hover:border-zinc-500 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Compact Form Body + Pinned Footer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSave(false);
          }}
          className="flex-1 flex flex-col min-h-0"
        >
          <div className="flex-1 overflow-y-auto modal-scroll px-5 py-3.5 flex flex-col gap-3">
            {/* Row 1: 3-column Identity & Contact */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-5">
                <label htmlFor="np-company" className={labelClass}>
                  Nome da Empresa <span className="text-red-500 dark:text-red-400">*</span>
                </label>
                <input
                  ref={companyInputRef}
                  id="np-company"
                  type="text"
                  value={companyName}
                  onChange={(e) => {
                    setCompanyName(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Ex: Clínica Sorriso"
                  className={`w-full rounded-lg border px-2.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-400 focus:outline-none ${
                    error
                      ? 'border-red-500 bg-red-50 dark:bg-red-950/30'
                      : 'border-slate-300 dark:border-[#2E2E38] bg-[#F9FAFB] dark:bg-[#0D0D12] focus:border-[#F97316]'
                  }`}
                />
                {error && <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">{error}</p>}
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="np-phone" className={labelClass}>
                  Telefone / WhatsApp
                </label>
                <input
                  id="np-phone"
                  type="text"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(formatPhoneMaskBR(e.target.value))}
                  placeholder="(54) 99999-9999"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>

              <div className="sm:col-span-3">
                <label htmlFor="np-contact" className={labelClass}>
                  Nome do Decisor
                </label>
                <input
                  id="np-contact"
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Ex: Dra. Camila"
                  className={inputClass}
                />
              </div>
            </div>

            {/* Row 2: Quick Diagnostic with 1-click Multi-Select Pills */}
            <div className="rounded-lg border border-slate-200 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12]/60 p-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="np-site-summary" className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#F97316] shrink-0" />
                  <span>Diagnóstico rápido da presença atual</span>
                </label>
                <span className="text-[10px] text-slate-500 dark:text-zinc-300 hidden sm:inline">
                  Alimenta o Briefing Inicial
                </span>
              </div>

              <div className="flex flex-wrap gap-1 sm:gap-1.5" data-testid="np-diagnostic-tags">
                {NEW_PROSPECT_DIAGNOSTIC_TAGS.map((tag) => {
                  const active = selectedTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setWebsiteOrSocial((prev) =>
                          toggleDiagnosticTag(prev, tag, NEW_PROSPECT_DIAGNOSTIC_TAGS)
                        )
                      }
                      className={`px-1.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#F97316] border-[#F97316] text-white'
                          : 'bg-white dark:bg-[#15151B] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-white hover:border-[#F97316]/70'
                      }`}
                    >
                      {active ? `✓ ${tag}` : tag}
                    </button>
                  );
                })}
              </div>

              <input
                id="np-site-summary"
                type="text"
                value={websiteOrSocial}
                onChange={(e) => setWebsiteOrSocial(e.target.value)}
                placeholder="Clique nas tags acima ou digite observação rápida do diagnóstico..."
                className={inputClass}
              />
            </div>

            {/* Row 3: 3-column Niche Dropdown (+ Add New), Initial Stage, Responsible */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <label htmlFor="np-niche" className="text-xs font-semibold text-slate-800 dark:text-white truncate">
                    Nicho / Segmento
                  </label>
                  {!isAddingNiche && (
                    <button
                      type="button"
                      data-testid="np-add-niche-shortcut"
                      onClick={() => setIsAddingNiche(true)}
                      className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-500 dark:hover:text-orange-300 cursor-pointer whitespace-nowrap"
                    >
                      + Novo
                    </button>
                  )}
                </div>

                {!isAddingNiche ? (
                  <select
                    id="np-niche"
                    value={niche}
                    onChange={(e) => {
                      if (e.target.value === ADD_NEW_NICHE_OPTION) {
                        setIsAddingNiche(true);
                        return;
                      }
                      setNiche(e.target.value);
                    }}
                    className={`${inputClass} cursor-pointer`}
                  >
                    <option value="" className="bg-white dark:bg-[#15151B] text-slate-500 dark:text-zinc-300">
                      Selecione o nicho...
                    </option>
                    {nicheOptions.map((item) => (
                      <option key={item} value={item} className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">
                        {item}
                      </option>
                    ))}
                    <option value={ADD_NEW_NICHE_OPTION} className="bg-white dark:bg-[#15151B] text-orange-600 dark:text-orange-400 font-semibold">
                      + Adicionar novo nicho
                    </option>
                  </select>
                ) : (
                  <div className="flex items-center gap-1" data-testid="new-niche-inline-form">
                    <input
                      ref={newNicheInputRef}
                      type="text"
                      value={newNicheDraft}
                      onChange={(e) => setNewNicheDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleConfirmAddNiche();
                        } else if (e.key === 'Escape') {
                          setIsAddingNiche(false);
                        }
                      }}
                      placeholder="Novo nicho..."
                      className={`${inputClass} flex-1 min-w-0`}
                    />
                    <button
                      type="button"
                      data-testid="save-new-niche-btn"
                      onClick={handleConfirmAddNiche}
                      aria-label="Salvar novo nicho"
                      className="rounded-lg bg-[#F97316] hover:bg-[#EA580C] p-1.5 text-white cursor-pointer shrink-0"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsAddingNiche(false)}
                      aria-label="Cancelar novo nicho"
                      className="rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-slate-100 dark:bg-[#0D0D12] p-1.5 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="np-status" className={labelClass}>
                  Etapa inicial
                </label>
                <select
                  id="np-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as LeadStatus)}
                  className={`${inputClass} cursor-pointer`}
                >
                  {LEAD_STATUSES.map((st) => (
                    <option key={st} value={st} className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="np-owner" className={labelClass}>
                  Sócio Responsável
                </label>
                <select
                  id="np-owner"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  className={`${inputClass} cursor-pointer`}
                >
                  {Array.from(new Set([...teamMembers, owner].filter(Boolean))).map((member) => (
                    <option key={member} value={member} className="bg-white dark:bg-[#15151B] text-slate-900 dark:text-white">
                      {member}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 4: Estimated Value (+ Shortcuts) + Próximo Retorno (+ Hoje/Amanhã) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <div className="flex items-center justify-between gap-1.5 mb-1">
                  <label htmlFor="np-value" className="text-xs font-semibold text-slate-800 dark:text-white truncate">
                    Valor Estimado (R$)
                  </label>
                  <div className="flex items-center gap-1 shrink-0">
                    {NEW_PROSPECT_VALUE_SHORTCUTS.map((val) => {
                      const active = Number(estimatedValue) === val;
                      const formatted = val.toLocaleString('pt-BR');
                      return (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setEstimatedValue(String(val))}
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-mono tabular-nums font-semibold cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#F97316] border-[#F97316] text-white'
                              : 'bg-slate-50 dark:bg-[#0D0D12] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-zinc-200 hover:border-[#F97316] hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {formatted}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <input
                  id="np-value"
                  type="number"
                  min="0"
                  step="100"
                  value={estimatedValue}
                  onChange={(e) => setEstimatedValue(e.target.value)}
                  placeholder="Ex: 1999"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>

              <div>
                <div className="flex items-center justify-between gap-1.5 mb-1">
                  <label htmlFor="np-followup" className="text-xs font-semibold text-slate-800 dark:text-white truncate">
                    Próximo Retorno
                  </label>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setQuickReturnOffset(0)}
                      className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer transition-colors ${
                        nextReturnDate === todayIso
                          ? 'bg-sky-600 border-sky-500 dark:border-sky-400 text-white'
                          : 'bg-slate-50 dark:bg-[#0D0D12] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-zinc-200 hover:border-sky-500 dark:hover:border-sky-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Hoje
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickReturnOffset(1)}
                      className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer transition-colors ${
                        nextReturnDate === tomorrowIso
                          ? 'bg-sky-600 border-sky-500 dark:border-sky-400 text-white'
                          : 'bg-slate-50 dark:bg-[#0D0D12] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-zinc-200 hover:border-sky-500 dark:hover:border-sky-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Amanhã
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    id="np-followup"
                    type="date"
                    value={nextReturnDate}
                    onChange={(e) => setNextReturnDate(e.target.value)}
                    className={`${inputClass} flex-1 min-w-0 font-mono tabular-nums`}
                  />
                  <input
                    id="np-followup-time"
                    aria-label="Horário do próximo retorno"
                    type="time"
                    value={nextReturnTime}
                    onChange={(e) => setNextReturnTime(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-[#F9FAFB] dark:bg-[#0D0D12] px-2 py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-white focus:border-[#F97316] focus:outline-none w-28 shrink-0"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <span className="text-[10px] font-semibold text-slate-600 dark:text-zinc-300">
                    Atribuir retorno para:
                  </span>
                  {Array.from(new Set([...teamMembers, followUpOwner].filter(Boolean))).map((member) => {
                    const active = followUpOwner === member;
                    return (
                      <button
                        key={member}
                        type="button"
                        data-testid={`np-followup-owner-${member}`}
                        aria-pressed={active}
                        onClick={() => setFollowUpOwner(member)}
                        className={`px-2 py-0.5 rounded border text-[10px] font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#F97316] border-[#F97316] text-white'
                            : 'bg-slate-50 dark:bg-[#0D0D12] border-slate-300 dark:border-[#2E2E38] text-slate-700 dark:text-zinc-200 hover:border-slate-400 dark:hover:border-zinc-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {member}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Row 5: Compact Digital Presence (3-col row + Facebook/Other below + Auto-detection) */}
            <div className="pt-2.5 border-t border-slate-200 dark:border-[#2E2E38] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                  Presença Digital <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-300">(auto-detecta links)</span>
                </span>
                {autoMoveHint && (
                  <span
                    data-testid="np-url-autodetect-hint"
                    className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap"
                  >
                    ✓ {autoMoveHint}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="np-url-site" className={labelClass}>
                    Site
                  </label>
                  <input
                    id="np-url-site"
                    type="text"
                    value={websiteUrl}
                    onChange={(e) => handleSmartUrlChange('websiteUrl', e.target.value)}
                    placeholder="https://empresa.com.br"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="np-url-gmn" className={labelClass}>
                    Google Meu Negócio
                  </label>
                  <input
                    id="np-url-gmn"
                    type="text"
                    value={googleBusinessUrl}
                    onChange={(e) => handleSmartUrlChange('googleBusinessUrl', e.target.value)}
                    placeholder="https://maps.app.goo.gl/..."
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="np-url-instagram" className={labelClass}>
                    Instagram
                  </label>
                  <input
                    id="np-url-instagram"
                    type="text"
                    value={instagramUrl}
                    onChange={(e) => handleSmartUrlChange('instagramUrl', e.target.value)}
                    placeholder="https://instagram.com/..."
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="np-url-social" className={labelClass}>
                  Facebook / Outras mídias
                </label>
                <input
                  id="np-url-social"
                  type="text"
                  value={socialOrOtherUrl}
                  onChange={(e) => handleSmartUrlChange('otherSocialUrl', e.target.value)}
                  placeholder="https://facebook.com/pagina, Linktree, TikTok, LinkedIn..."
                  className={inputClass}
                />
              </div>
            </div>

            {/* Row 6: Compact Observations */}
            <div>
              <label htmlFor="np-notes" className={labelClass}>
                Observações / Briefing Inicial
              </label>
              <textarea
                id="np-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Pontos de melhoria no site, perfil do decisor, melhor horário para contato..."
                className={`${inputClass} min-h-[52px] resize-none leading-relaxed`}
              />
            </div>
          </div>

          {/* Pinned High-Contrast Footer */}
          <div className="shrink-0 px-5 py-3 border-t border-slate-200 dark:border-[#2E2E38] bg-slate-50 dark:bg-[#0D0D12] flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-[#2E2E38] bg-white dark:bg-[#15151B] text-xs font-semibold text-slate-700 dark:text-white hover:border-slate-400 dark:hover:border-zinc-500 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="np-save-and-next-btn"
              onClick={() => handleSave(true)}
              className="px-3.5 py-2 rounded-lg border border-orange-300 dark:border-[#F97316]/60 bg-orange-50 dark:bg-orange-500/15 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-500/25 dark:hover:text-white transition-colors cursor-pointer"
            >
              Salvar e cadastrar próximo
            </button>
            <button
              type="submit"
              data-testid="np-save-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-xs font-bold text-white shadow-md transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Salvar Prospect</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
