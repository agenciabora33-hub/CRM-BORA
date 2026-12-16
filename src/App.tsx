import { useCallback, useEffect, useMemo, useState } from 'react';
import { AgendaView } from './components/AgendaView';
import { DashboardView } from './components/DashboardView';
import { Header } from './components/Header';
import { KanbanBoard } from './components/KanbanBoard';
import { LeadDetailDrawer } from './components/LeadDetailDrawer';
import { MeetingRadarBar } from './components/MeetingRadarBar';
import { NewProspectModal } from './components/NewProspectModal';
import { PartnerSelectModal } from './components/PartnerSelectModal';
import { ContractAcceptedPayload, PublicProposalView } from './components/PublicProposalView';
import { QuotesView } from './components/QuotesView';
import { ReminderAlertManager } from './components/ReminderAlertManager';
import { SettingsModal } from './components/SettingsModal';
import { TableView } from './components/TableView';
import { ToastContainer } from './components/ToastContainer';
import { useCrmStore } from './hooks/useCrmStore';
import { useQuotesStore } from './hooks/useQuotesStore';
import { useTheme } from './hooks/useTheme';
import { AppView, Lead, LeadStatus, QuoteProposal, ServiceLog } from './types/crm';
import {
  loadSoundMutedPreference,
  playReminderChime,
  saveSoundMutedPreference,
  unlockAudioContext,
} from './utils/audioAlert';
import { generateUuid } from './utils/crmLogic';
import {
  resolvePublicProposalAutoApproveFromLocation,
  resolvePublicProposalIdFromLocation,
} from './utils/proposalLogic';
import {
  buildQuoteServiceLog,
  calculateQuoteTotals,
  extractDeliverablesForLeadScopes,
  shouldAutoAdvanceLeadToProposal,
} from './utils/quoteLogic';

function resolveInitialViewFromUrl(): AppView {
  if (typeof window === 'undefined') return 'kanban';
  const params = new URLSearchParams(window.location.search);
  const rawView = (params.get('view') || window.location.hash.replace(/^#\/?/, '') || '')
    .trim()
    .toLowerCase();

  if (rawView === 'quotes' || rawView === 'orcamentos' || rawView === 'orçamentos' || rawView === 'propostas') {
    return 'quotes';
  }
  if (rawView === 'agenda') return 'agenda';
  if (rawView === 'dashboard') return 'dashboard';
  if (rawView === 'table' || rawView === 'tabela') return 'table';
  return 'kanban';
}

export default function App() {
  const {
    leads,
    settings,
    partnerConfirmed,
    isConnected,
    isSyncing,
    isSavingToSheets,
    sheetsSaveStatus,
    corruptedRemoteLogIds,
    toasts,
    dismissToast,
    pushToast,
    createLead,
    updateLead,
    moveLeadStatus,
    incrementCall,
    quickNoAnswerPlus2d,
    deleteLead,
    setActiveUser,
    confirmActivePartner,
    updateSettings,
    syncFromSheets,
    pushAllToSheets,
    refreshOnLeadOpen,
    refreshLeadNow,
    resetDemoData,
  } = useCrmStore();

  const { quotes, upsertQuote, updateQuoteStatus, deleteQuote } = useQuotesStore();

  const quoteLeadIds = useMemo(
    () =>
      new Set(
        quotes.map((q) => q.leadId).filter((id): id is string => Boolean(id))
      ),
    [quotes]
  );

  const [publicProposalId, setPublicProposalId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return resolvePublicProposalIdFromLocation(window.location.search, window.location.pathname);
  });
  const [autoApproveProposal, setAutoApproveProposal] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return resolvePublicProposalAutoApproveFromLocation(window.location.search);
  });
  const [activeView, setActiveView] = useState<AppView>(resolveInitialViewFromUrl);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [quoteTargetLead, setQuoteTargetLead] = useState<Lead | null>(null);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [newModalStatus, setNewModalStatus] = useState<LeadStatus>('Para Prospectar');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [callReturnDueOnly, setCallReturnDueOnly] = useState(false);
  const [prototypeQueueOnly, setPrototypeQueueOnly] = useState(false);
  const [isSoundMuted, setIsSoundMuted] = useState<boolean>(loadSoundMutedPreference);
  const { theme, toggleTheme } = useTheme();

  const selectedLead = leads.find((l) => l.id === selectedLeadId) ?? null;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleUnlock = () => {
      unlockAudioContext();
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true });
    window.addEventListener('keydown', handleUnlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, []);

  const handleToggleSoundMute = useCallback(() => {
    setIsSoundMuted((prev) => {
      const next = !prev;
      saveSoundMutedPreference(next);
      if (!next) {
        unlockAudioContext();
        playReminderChime(true);
        pushToast('Som de alertas ativado!', 'info');
      } else {
        pushToast('Alertas sonoros silenciados.', 'info');
      }
      return next;
    });
  }, [pushToast]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      setPublicProposalId(
        resolvePublicProposalIdFromLocation(window.location.search, window.location.pathname)
      );
      setAutoApproveProposal(
        resolvePublicProposalAutoApproveFromLocation(window.location.search)
      );
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (publicProposalId) return;
    const url = new URL(window.location.href);
    if (activeView === 'kanban') {
      url.searchParams.delete('view');
    } else {
      url.searchParams.set('view', activeView);
    }
    window.history.replaceState(null, '', url.toString());
  }, [activeView, publicProposalId]);

  const handleOpenNewProspect = (initialStatus: LeadStatus = 'Para Prospectar') => {
    setNewModalStatus(initialStatus);
    setIsNewModalOpen(true);
  };

  const handleSelectLead = (lead: Lead) => {
    setSelectedLeadId(lead.id);
    refreshOnLeadOpen();
  };

  const handleGenerateQuoteForLead = (leadDraft: Lead) => {
    setQuoteTargetLead(leadDraft);
    setSelectedLeadId(null);
    setActiveView('quotes');
  };

  const handleConsumeInitialLead = useCallback(() => {
    setQuoteTargetLead(null);
  }, []);

  const handleProposalGenerated = useCallback(
    (quote: QuoteProposal) => {
      if (!quote.leadId) {
        pushToast(`PDF ${quote.code} gerado e salvo em Orçamentos Recentes!`, 'success');
        return;
      }

      const targetLead = leads.find((l) => l.id === quote.leadId);
      if (!targetLead) {
        pushToast(`PDF ${quote.code} gerado e salvo em Orçamentos Recentes!`, 'success');
        return;
      }

      const totals = calculateQuoteTotals(
        quote.items,
        quote.setupDiscount,
        quote.monthlyDiscount
      );
      const quoteLog = buildQuoteServiceLog(quote, totals, settings.activeUser);
      const shouldAdvance = shouldAutoAdvanceLeadToProposal(targetLead.status);
      const nextStatus: LeadStatus = shouldAdvance ? 'Proposta Enviada' : targetLead.status;
      const syncedScopes = extractDeliverablesForLeadScopes(quote.items);

      const updatedLead: Lead = {
        ...targetLead,
        status: nextStatus,
        estimatedValue:
          totals.setupTotal > 0 ? totals.setupTotal : targetLead.estimatedValue,
        proposalMonthlyFee: totals.monthlyTotal,
        ...(syncedScopes.length > 0 ? { proposalScopes: syncedScopes } : {}),
        contractStatus:
          !targetLead.contractStatus || targetLead.contractStatus === 'not_sent'
            ? 'awaiting_acceptance'
            : targetLead.contractStatus,
        serviceLogs: [quoteLog, ...(Array.isArray(targetLead.serviceLogs) ? targetLead.serviceLogs : [])],
      };

      const toastMsg = shouldAdvance
        ? `PDF ${quote.code} gerado! Lead movido para "Proposta Enviada" com escopo e valores sincronizados.`
        : `PDF ${quote.code} gerado e sincronizado no card de ${targetLead.companyName}!`;

      updateLead(updatedLead, toastMsg);
    },
    [leads, pushToast, settings.activeUser, updateLead]
  );

  const handlePublicContractGenerated = useCallback(
    (target: Lead, contract: ContractAcceptedPayload) => {
      const now = new Date();
      const day = String(now.getDate()).padStart(2, '0');
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = now.getFullYear();
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const timestamp = `${day}/${month}/${year} ${hours}:${minutes}`;

      const acceptedLog: ServiceLog = {
        id: generateUuid(),
        timestamp,
        author: contract.clientLegalName || target.contactName || 'Cliente',
        targetStatus: 'Proposta Enviada',
        content: '✍️ Proposta aceita e contrato gerado no Autentique',
      };

      const updatedLead: Lead = {
        ...target,
        status: 'Proposta Enviada',
        ...(typeof contract.setupValue === 'number' && contract.setupValue > 0
          ? { estimatedValue: contract.setupValue }
          : {}),
        ...(typeof contract.monthlyFee === 'number'
          ? { proposalMonthlyFee: contract.monthlyFee }
          : {}),
        ...(Array.isArray(contract.proposalScopes) && contract.proposalScopes.length > 0
          ? { proposalScopes: contract.proposalScopes }
          : {}),
        contractStatus: 'contract_generated',
        contractUrl: contract.shortLink,
        contractDocumentId: contract.documentId,
        contractAcceptedAt: now.toISOString(),
        clientLegalName: contract.clientLegalName,
        clientTaxId: contract.clientTaxId,
        clientEmail: contract.clientEmail,
        clientAddress: contract.clientAddress,
        serviceLogs: [acceptedLog, ...(Array.isArray(target.serviceLogs) ? target.serviceLogs : [])],
      };

      updateLead(updatedLead, 'Proposta aceita e contrato gerado no Autentique!');
    },
    [updateLead]
  );

  if (publicProposalId) {
    const publicTargetLead = leads.find((l) => l.id === publicProposalId) ?? null;
    return (
      <>
        <PublicProposalView
          lead={publicTargetLead}
          isLoadingRemote={isSyncing}
          logoUrl={settings.logoUrl}
          autoOpenQualification={autoApproveProposal}
          onContractGenerated={handlePublicContractGenerated}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F5F7] dark:bg-[#070709] text-slate-900 dark:text-zinc-100 flex flex-col overflow-x-hidden transition-colors duration-200">
      <Header
        activeView={activeView}
        onChangeView={setActiveView}
        settings={settings}
        theme={theme}
        onToggleTheme={toggleTheme}
        isConnected={isConnected}
        isSyncing={isSyncing}
        isSavingToSheets={isSavingToSheets}
        sheetsSaveStatus={sheetsSaveStatus}
        isSoundMuted={isSoundMuted}
        onToggleSoundMute={handleToggleSoundMute}
        onChangeActiveUser={setActiveUser}
        onManualSync={() => {
          void syncFromSheets();
        }}
        onOpenNewProspect={() => handleOpenNewProspect('Para Prospectar')}
        onOpenSettings={() => setIsSettingsOpen(true)}
      />

      <main className="flex-1 max-w-[1760px] w-full min-w-0 mx-auto px-3 sm:px-5 pt-28 md:pt-[70px] pb-4">
        {activeView === 'kanban' && (
          <>
            <MeetingRadarBar
              leads={leads}
              overdueFilterActive={overdueOnly}
              callReturnFilterActive={callReturnDueOnly}
              prototypeQueueActive={prototypeQueueOnly}
              onToggleOverdueFilter={() => {
                setOverdueOnly((prev) => {
                  const next = !prev;
                  if (next) {
                    setCallReturnDueOnly(false);
                    setPrototypeQueueOnly(false);
                  }
                  return next;
                });
              }}
              onToggleCallReturnFilter={() => {
                setCallReturnDueOnly((prev) => {
                  const next = !prev;
                  if (next) {
                    setOverdueOnly(false);
                    setPrototypeQueueOnly(false);
                  }
                  return next;
                });
              }}
              onTogglePrototypeQueue={() => {
                setPrototypeQueueOnly((prev) => {
                  const next = !prev;
                  if (next) {
                    setOverdueOnly(false);
                    setCallReturnDueOnly(false);
                  }
                  return next;
                });
              }}
              onSelectLead={handleSelectLead}
              onOpenAgenda={() => setActiveView('agenda')}
            />

            <KanbanBoard
              leads={leads}
              teamMembers={settings.teamMembers}
              quoteLeadIds={quoteLeadIds}
              overdueOnly={overdueOnly}
              callReturnDueOnly={callReturnDueOnly}
              prototypeQueueOnly={prototypeQueueOnly}
              onClearQuickFilters={() => {
                setOverdueOnly(false);
                setCallReturnDueOnly(false);
                setPrototypeQueueOnly(false);
              }}
              onSelectLead={handleSelectLead}
              onIncrementCall={incrementCall}
              onQuickNoAnswerPlus2d={quickNoAnswerPlus2d}
              onCopyPhone={(phone) => pushToast(`Telefone copiado: ${phone}`, 'info')}
              onMoveStatus={moveLeadStatus}
              onOpenNewProspect={handleOpenNewProspect}
            />
          </>
        )}

        {activeView === 'agenda' && (
          <AgendaView
            leads={leads}
            teamMembers={settings.teamMembers}
            activeUser={settings.activeUser}
            onSelectLead={handleSelectLead}
            onUpdateLead={updateLead}
          />
        )}

        {activeView === 'quotes' && (
          <QuotesView
            leads={leads}
            quotes={quotes}
            activeUser={settings.activeUser}
            logoUrl={settings.logoUrl}
            companyName={settings.companyName}
            initialLeadForQuote={quoteTargetLead}
            onConsumeInitialLead={handleConsumeInitialLead}
            onSaveQuote={upsertQuote}
            onUpdateQuoteStatus={updateQuoteStatus}
            onDeleteQuote={deleteQuote}
            onProposalGenerated={handleProposalGenerated}
            onOpenLead={handleSelectLead}
            onNotify={pushToast}
          />
        )}

        {activeView === 'dashboard' && (
          <DashboardView
            leads={leads}
            teamMembers={settings.teamMembers}
            theme={theme}
            onSelectLead={handleSelectLead}
          />
        )}

        {activeView === 'table' && (
          <TableView
            leads={leads}
            teamMembers={settings.teamMembers}
            onSelectLead={handleSelectLead}
            onIncrementCall={incrementCall}
            onMoveStatus={moveLeadStatus}
            onNotifyExport={() => pushToast('CSV exportado com sucesso!', 'success')}
          />
        )}
      </main>

      <NewProspectModal
        isOpen={isNewModalOpen}
        defaultOwner={settings.activeUser}
        defaultStatus={newModalStatus}
        teamMembers={settings.teamMembers}
        existingNiches={leads.map((l) => l.niche).filter(Boolean)}
        onClose={() => setIsNewModalOpen(false)}
        onCreate={createLead}
      />

      <LeadDetailDrawer
        lead={selectedLead}
        teamMembers={settings.teamMembers}
        activeUser={settings.activeUser}
        logoUrl={settings.logoUrl}
        companyName={settings.companyName}
        isConnected={isConnected}
        isSyncing={isSyncing}
        isSavingToSheets={isSavingToSheets}
        sheetsSaveStatus={sheetsSaveStatus}
        isCorruptedRemoteLogs={selectedLead ? corruptedRemoteLogIds.has(selectedLead.id) : false}
        onRefreshFromSheets={() => {
          void refreshLeadNow();
        }}
        onClose={() => setSelectedLeadId(null)}
        onSave={(updated, toastLabel) => updateLead(updated, toastLabel ?? 'Alterações salvas!')}
        onDelete={deleteLead}
        onGenerateQuote={handleGenerateQuoteForLead}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        settings={settings}
        isSyncing={isSyncing}
        onClose={() => setIsSettingsOpen(false)}
        onSaveSettings={updateSettings}
        onTestAndSync={syncFromSheets}
        onPushAll={pushAllToSheets}
        onResetDemoData={resetDemoData}
        onCopiedScript={() => pushToast('Código Code.gs copiado para a área de transferência!', 'info')}
      />

      <PartnerSelectModal
        isOpen={!partnerConfirmed && activeView !== 'quotes'}
        companyName={settings.companyName}
        logoUrl={settings.logoUrl}
        teamMembers={settings.teamMembers}
        initialSelected={settings.activeUser}
        onConfirm={confirmActivePartner}
      />

      <ReminderAlertManager
        leads={leads}
        teamMembers={settings.teamMembers}
        activeUser={settings.activeUser}
        partnerConfirmed={partnerConfirmed}
        isSoundMuted={isSoundMuted}
        onOpenLead={handleSelectLead}
        onUpdateLead={(updated, toastLabel) =>
          updateLead(updated, toastLabel ?? 'Agenda atualizada!')
        }
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

