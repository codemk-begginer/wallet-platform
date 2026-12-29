import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  AuditLog,
  AuthResponse,
  DashboardSummary,
  Page,
  User,
  Wallet,
  WalletTransaction,
} from './models';

export interface HistoryFilters {
  walletId?: number | null;
  txType?: string | null;
  status?: string | null;
  page?: number;
  size?: number;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);

  register(email: string, fullName: string, password: string) {
    return this.http.post<AuthResponse>('/api/auth/register', { email, fullName, password });
  }

  registerKyc(formData: FormData) {
    return this.http.post<AuthResponse>('/api/auth/register-kyc', formData);
  }

  login(email: string, password: string) {
    return this.http.post<AuthResponse>('/api/auth/login', { email, password });
  }

  me() {
    return this.http.get<User>('/api/auth/me');
  }

  wallets() {
    return this.http.get<Wallet[]>('/api/wallets');
  }

  wallet(id: number) {
    return this.http.get<Wallet>(`/api/wallets/${id}`);
  }

  createWallet(name: string, currency: string) {
    return this.http.post<Wallet>('/api/wallets', { name, currency });
  }

  updateLimits(id: number, perTransactionLimit: number, dailyLimit: number) {
    return this.http.put<Wallet>(`/api/wallets/${id}/limits`, { perTransactionLimit, dailyLimit });
  }

  updateStatus(id: number, status: 'ACTIVE' | 'BLOCKED') {
    return this.http.put<Wallet>(`/api/wallets/${id}/status`, { status });
  }

  deposit(walletId: number, amount: number, description?: string) {
    return this.http.post<WalletTransaction>(`/api/wallets/${walletId}/deposit`, { amount, description });
  }

  withdraw(walletId: number, amount: number, description?: string) {
    return this.http.post<WalletTransaction>(`/api/wallets/${walletId}/withdraw`, { amount, description });
  }

  transfer(body: {
    sourceWalletId: number;
    targetWalletId?: number;
    recipientEmail?: string;
    amount: number;
    description?: string;
  }) {
    return this.http.post<WalletTransaction>('/api/transfers', body);
  }

  history(filters: HistoryFilters) {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== null && value !== undefined && value !== '') params = params.set(key, String(value));
    }
    return this.http.get<Page<WalletTransaction>>('/api/transactions', { params });
  }

  byReference(reference: string) {
    return this.http.get<WalletTransaction>(`/api/transactions/${encodeURIComponent(reference)}`);
  }

  dashboard() {
    return this.http.get<DashboardSummary>('/api/dashboard');
  }

  audit(page = 0, size = 50) {
    return this.http.get<Page<AuditLog>>('/api/audit', { params: { page, size } });
  }
}

/** Référence de l'opération refusée, quand le backend l'a tracée en base. */
export function errorReference(err: unknown): string | undefined {
  return err instanceof HttpErrorResponse ? err.error?.reference : undefined;
}

export function errorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Serveur injoignable. Vérifiez que le backend est démarré.';
    return err.error?.message ?? `Erreur ${err.status}`;
  }
  return 'Erreur inattendue';
}
