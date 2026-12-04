import { api } from './api';
import type { Paged } from '../types/api';
import type { Product } from '../types/entities';

/**
 * Withdrawal requests — what an approver acts on.
 *
 * The approval queue on the device is this list, not /approvals: the
 * multi-step approval instances under /approvals are a governance record,
 * while PATCH /requests/:id/approve is the decision a supervisor actually
 * makes. Both exist; this is the one with work in it.
 */
export const REQUEST_PENDING_STATUSES = ['SUBMITTED', 'PENDING_APPROVAL'] as const;

export interface RequestItem {
  id: string;
  productId: string;
  /** `quantity*`, not `qty*` — the fulfillment lines are the ones that use qty. */
  quantityRequested: number;
  quantityApproved?: number | null;
  quantityIssued?: number;
  serialNumber?: string | null;
  product?: Product | null;
}

/** One line the warehouse cannot cover, as the list endpoint computes it. */
export interface StockShortage {
  productName: string;
  requested: number;
  available: number;
}

export interface WithdrawalRequest {
  id: string;
  refNumber: string;
  requesterId?: string | null;
  department?: string | null;
  purpose?: string | null;
  status: string;
  priority?: string | null;
  requiredDate?: string | null;
  rejectReason?: string | null;
  notes?: string | null;
  /** Optimistic-locking counter — a stale decision is refused. */
  version?: number;
  createdAt?: string;
  requester?: { id: string; fullName?: string | null } | null;
  approver?: { fullName?: string | null } | null;
  items?: RequestItem[];
  /** Business-facing state derived by the backend; prefer it over `status`. */
  stage?: string | null;
  fulfillmentStatus?: string | null;
  deliveryMethod?: string | null;
  rmaCaseNumber?: string | null;
  /**
   * Whether stock covers the request. Computed by GET /requests only — the
   * single-request endpoint does NOT return it, so a detail screen has to
   * carry the figure in from the list row rather than re-read it.
   */
  stockOk?: boolean;
  stockShortages?: StockShortage[];
}

export const requestsService = {
  async list(params: { status?: string; page?: number; limit?: number } = {}) {
    const { data } = await api.get('/requests', { params });
    return data as Paged<WithdrawalRequest>;
  },

  async byId(id: string) {
    const { data } = await api.get(`/requests/${id}`);
    return data as WithdrawalRequest;
  },

  /**
   * Decide a request. `approved` is required — the backend used to read a
   * missing flag as a rejection, so it is always sent explicitly. Leaving
   * `picks` out means FIFO allocation, which is what a phone should do.
   */
  async decide(id: string, approved: boolean, rejectReason?: string) {
    const { data } = await api.patch(`/requests/${id}/approve`, {
      approved,
      ...(rejectReason ? { rejectReason } : {}),
    });
    return data as WithdrawalRequest;
  },
};
