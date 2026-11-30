import { useCallback, useEffect, useState } from 'react';
import { QuoteProposal, QuoteStatus } from '../types/crm';

const QUOTES_STORAGE_KEY = 'bora_crm_quotes_v1';

function loadInitialQuotes(): QuoteProposal[] {
  try {
    const raw = localStorage.getItem(QUOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is QuoteProposal => Boolean(item && typeof item === 'object' && item.id));
  } catch {
    return [];
  }
}

export function useQuotesStore() {
  const [quotes, setQuotes] = useState<QuoteProposal[]>(loadInitialQuotes);

  useEffect(() => {
    try {
      localStorage.setItem(QUOTES_STORAGE_KEY, JSON.stringify(quotes));
    } catch {
      // ignore storage quota errors
    }
  }, [quotes]);

  const upsertQuote = useCallback((quote: QuoteProposal) => {
    const stamped: QuoteProposal = {
      ...quote,
      updatedAt: new Date().toISOString(),
    };
    setQuotes((prev) => {
      const exists = prev.some((q) => q.id === stamped.id);
      if (exists) {
        return prev.map((q) => (q.id === stamped.id ? stamped : q));
      }
      return [stamped, ...prev];
    });
    return stamped;
  }, []);

  const updateQuoteStatus = useCallback((quoteId: string, status: QuoteStatus) => {
    setQuotes((prev) =>
      prev.map((q) =>
        q.id === quoteId
          ? {
              ...q,
              status,
              updatedAt: new Date().toISOString(),
            }
          : q
      )
    );
  }, []);

  const deleteQuote = useCallback((quoteId: string) => {
    setQuotes((prev) => prev.filter((q) => q.id !== quoteId));
  }, []);

  return {
    quotes,
    upsertQuote,
    updateQuoteStatus,
    deleteQuote,
  };
}
