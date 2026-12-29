import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  AdminAuditRow,
  AdminOverview,
  AdminTransactionPage,
  AdminUserDetail,
  AdminUserRow,
  KycStatus,
  Page,
  User,
  Wallet,
} from './models';

export interface AdminTxFilters {
  q?: string;
  txType?: string;
  status?: string;
  currency?: string;
  userId?: number | null;
  from?: string;
  to?: string;
  page?: number;
  size?: number;
}

function toParams(filters: object): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== null && value !== undefined && value !== '') params = params.set(key, String(value));
  }
  return params;
}

@Injectable({ providedIn: 'root' })
export class AdminApiService {
  private http = inject(HttpClient);

  overview() {
    return this.http.get<AdminOverview>('/api/admin/overview');
  }

  transactions(filters: AdminTxFilters) {
    return this.http.get<AdminTransactionPage>('/api/admin/transactions', { params: toParams(filters) });
  }

  users(filters: { q?: string; kyc?: string; role?: string; page?: number; size?: number }) {
    return this.http.get<Page<AdminUserRow>>('/api/admin/users', { params: toParams(filters) });
  }

  user(id: number) {
    return this.http.get<AdminUserDetail>(`/api/admin/users/${id}`);
  }

  reviewKyc(id: number, status: Exclude<KycStatus, 'PENDING'>, reason?: string) {
    return this.http.put<User>(`/api/admin/users/${id}/kyc`, { status, reason });
  }

  kycDocument(id: number, kind: 'front' | 'back' | 'selfie') {
    return this.http.get(`/api/admin/users/${id}/kyc/${kind}`, { responseType: 'blob' });
  }

  updateWalletStatus(id: number, status: 'ACTIVE' | 'BLOCKED') {
    return this.http.put<Wallet>(`/api/admin/wallets/${id}/status`, { status });
  }

  audit(filters: { q?: string; action?: string; page?: number; size?: number }) {
    return this.http.get<Page<AdminAuditRow> & { actions: string[] }>('/api/admin/audit', { params: toParams(filters) });
  }
}
