// Who the property record screens look records up for. Buyers go by their own session; Seller Studio gives its own
// (its cookie, no coin charge) and opens a record in place rather than on a buyer page.
import { createContext, useContext } from 'react';
import type { CourtCase, CourtSearch, CourtSearchKind } from '../../shared/court-case';
import { courtCaseLookup, courtCaseSearch, registerToolRun, type RegisterToolAnswer } from './register';
import { useBuyerAuth } from './state';

export type RecordsClient = {
  seller?: { open: (id: string) => void; close: () => void };
  signedIn: boolean;
  run: (toolId: string, query: Record<string, string>) => Promise<RegisterToolAnswer>;
  courtCase: (cnr: string) => Promise<CourtCase>;
  courtSearch: (by: CourtSearchKind, words: string, state: string) => Promise<CourtSearch>;
};

export const SellerRecords = createContext<RecordsClient | null>(null);

export function useRecordsClient(): RecordsClient {
  const seller = useContext(SellerRecords), buyer = useBuyerAuth();
  return seller ?? {
    signedIn: buyer.signedIn,
    run: async (toolId, query) => registerToolRun(toolId, query, await buyer.getToken()),
    courtCase: async cnr => courtCaseLookup(cnr, await buyer.getToken()),
    courtSearch: async (by, words, state) => courtCaseSearch(by, words, state, await buyer.getToken()),
  };
}
