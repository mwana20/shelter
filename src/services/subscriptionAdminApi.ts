import { API_BASE_URL, getAccessToken } from './authApi';
import { SubscriptionDiscount, SubscriptionPaymentRecord, SubscriptionRecord } from './subscriptionApi';

export interface AdminSubscriptionConfig {
  id: string;
  baseMonthlyPrice: number | string;
  currency: string;
  freeValidityDays: number;
  freeListingLimit: number;
  freeMapUnlockLimit: number;
  paidListingLimit: number;
  paidMapUnlockLimit: number;
  discounts: Array<SubscriptionDiscount & { id?: string }>;
}

export interface AdminSubscription extends SubscriptionRecord {
  userId: string;
  createdAt: string;
  user: { id: string; email: string; fullName: string; role: string };
  payments: SubscriptionPaymentRecord[];
}

export interface AdminSubscriptionUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  accountStatus: string;
  subscriptions: SubscriptionRecord[];
}

export interface AdminPropertyReview {
  id: string;
  title: string;
  description: string;
  propertyType: string;
  listingType: string;
  price: number | string;
  currency: string;
  status: string;
  country: string;
  region: string;
  district: string;
  exactAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  createdAt: string;
  reviewNote?: string | null;
  owner: { id: string; fullName: string; email: string; phone?: string | null; role?: string };
  media: Array<{ id: string; publicUrl: string; mimeType: string; kind: string; isActive: boolean }>;
  reviewHistory: Array<{ id: string; action: string; notes?: string | null; fromStatus: string; toStatus: string; createdAt: string }>;
}

export interface AdminSellerAccount {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  role: 'SELLER' | 'AGENT';
  accountStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  approvedAt?: string | null;
  companyName?: string | null;
  agencyLicense?: string | null;
  country?: string | null;
  createdAt: string;
}

export interface AdminPropertyStatistics {
  totalProperties: number;
  soldProperties: number;
  availableProperties: number;
  newListings: number;
  newListingsPeriodDays: number;
  cumulativeListings: Array<{ month: string; totalProperties: number }>;
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

async function adminRequest<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = getAccessToken();
  if (!token) throw new Error('Sign in with an administrator account to continue.');
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const result = await response.json().catch(() => null) as ApiResponse<T> | null;
  if (!response.ok || !result?.success || result.data === undefined) {
    throw new Error(result?.message || 'Admin request failed.');
  }
  return result.data;
}

export const subscriptionAdminApi = {
  getPropertyStatistics: () => adminRequest<AdminPropertyStatistics>('/admin/properties/statistics'),

  getConfig: () => adminRequest<AdminSubscriptionConfig>('/admin/subscriptions/config'),

  updateConfig: (config: Omit<AdminSubscriptionConfig, 'id' | 'discounts'> & {
    discounts: SubscriptionDiscount[];
  }) => adminRequest<AdminSubscriptionConfig>('/admin/subscriptions/config', 'PUT', config),

  listSubscriptions: async (status = 'ALL') => {
    const query = new URLSearchParams({ page: '1', limit: '100', status });
    const result = await adminRequest<{ items: AdminSubscription[] }>(`/admin/subscriptions?${query}`);
    return result.items || [];
  },

  listUsers: async (search = '') => {
    const query = new URLSearchParams({ page: '1', limit: '100' });
    if (search.trim()) query.set('search', search.trim());
    const result = await adminRequest<{ items: AdminSubscriptionUser[] }>(`/admin/subscriptions/users?${query}`);
    return result.items || [];
  },

  grant: (userId: string, body: { plan: 'FREE' | 'PAID'; durationMonths?: number; reason: string }) =>
    adminRequest<SubscriptionRecord>(`/admin/subscriptions/users/${encodeURIComponent(userId)}/grant`, 'POST', body),

  revoke: (subscriptionId: string, reason: string) =>
    adminRequest<SubscriptionRecord>(`/admin/subscriptions/${encodeURIComponent(subscriptionId)}/revoke`, 'PUT', { reason }),

  listSellerAccounts: async (status = 'PENDING'): Promise<AdminSellerAccount[]> => {
    const query = new URLSearchParams({ page: '1', limit: '100', status });
    const result = await adminRequest<{ items: AdminSellerAccount[] }>(`/admin/owners?${query}`);
    return result.items || [];
  },

  approveSellerAccount: (userId: string) =>
    adminRequest<{ user: AdminSellerAccount }>(`/admin/owners/${encodeURIComponent(userId)}/approve`, 'PUT'),

  rejectSellerAccount: (userId: string, reason: string) =>
    adminRequest<{ user: AdminSellerAccount }>(`/admin/owners/${encodeURIComponent(userId)}/reject`, 'PUT', { reason }),

  listProperties: async (status = 'PENDING_REVIEW'): Promise<{ items: AdminPropertyReview[]; totalItems: number }> => {
    const items: AdminPropertyReview[] = [];
    let page = 1;
    let hasNextPage = true;
    let totalItems = 0;
    while (hasNextPage) {
      const query = new URLSearchParams({ page: String(page), limit: '100', status });
      const result = await adminRequest<{
        items: AdminPropertyReview[];
        pagination?: { totalItems?: number; hasNextPage?: boolean };
      }>(`/admin/properties?${query}`);
      items.push(...(result.items || []));
      totalItems = result.pagination?.totalItems ?? totalItems;
      hasNextPage = result.pagination?.hasNextPage ?? false;
      page += 1;
    }
    return { items, totalItems: totalItems || items.length };
  },

  reviewProperty: (propertyId: string, action: 'approve' | 'reject' | 'corrections', notes?: string) =>
    adminRequest<{ property: AdminPropertyReview }>(
      `/admin/properties/${encodeURIComponent(propertyId)}/${action === 'corrections' ? 'request-corrections' : action}`,
      'PUT',
      notes ? { notes } : {}
    )
};
