export type KycStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';
export type Role = 'USER' | 'ADMIN';
export type IdDocType = 'CNI' | 'PASSPORT' | 'RESIDENCE_CARD' | 'DRIVER_LICENSE';

export interface User {
  id: number;
  email: string;
  fullName: string;
  createdAt: string;
  phone?: string;
  birthDate?: string;
  birthPlace?: string;
  nationality?: string;
  country?: string;
  city?: string;
  address?: string;
  profession?: string;
  fundsSource?: string;
  idType?: IdDocType;
  idNumberMasked?: string;
  idIssueDate?: string;
  idExpiryDate?: string;
  kycStatus?: KycStatus;
  role?: Role;
  kycReviewedAt?: string;
  kycRejectionReason?: string;
  hasPin?: boolean;
  hasIdFront?: boolean;
  hasIdBack?: boolean;
  hasSelfie?: boolean;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export type WalletStatus = 'ACTIVE' | 'BLOCKED';
export type TxType = 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSFER';
export type TxStatus = 'SUCCESS' | 'FAILED';

export interface Wallet {
  id: number;
  userId: number;
  name: string;
  currency: string;
  balance: number;
  perTransactionLimit: number;
  dailyLimit: number;
  status: WalletStatus;
  createdAt: string;
  blockedByAdmin?: boolean;
}

export interface WalletTransaction {
  id: number;
  reference: string;
  txType: TxType;
  sourceWalletId?: number;
  targetWalletId?: number;
  amount: number;
  currency: string;
  status: TxStatus;
  failureReason?: string;
  description?: string;
  initiatedBy: number;
  createdAt: string;
}

export interface AuditLog {
  id: number;
  userId?: number;
  action: string;
  entityType?: string;
  entityId?: string;
  details?: string;
  ipAddress?: string;
  createdAt: string;
}

export interface Page<T> {
  items: T[];
  page: number;
  size: number;
  total: number;
}

export interface CurrencyStats {
  currency: string;
  deposits: number;
  withdrawals: number;
  transfersIn: number;
  transfersOut: number;
  successCount: number;
  failedCount: number;
}

export interface DailyPoint {
  day: string;
  currency: string;
  incoming: number;
  outgoing: number;
}

export interface DashboardSummary {
  balances: { currency: string; total: number; walletCount: number }[];
  walletCount: number;
  blockedWalletCount: number;
  last30Days: CurrencyStats[];
  daily: DailyPoint[];
  recent: WalletTransaction[];
}

export interface ApiError {
  code: string;
  message: string;
  reference?: string;
}

export interface TxParty {
  walletId: number;
  walletName: string;
  ownerId: number;
  ownerName: string;
  ownerEmail: string;
}

export interface AdminTransaction {
  transaction: WalletTransaction;
  source?: TxParty;
  target?: TxParty;
  initiator: { id: number; fullName: string; email: string };
}

export interface AdminTransactionPage extends Page<AdminTransaction> {
  volumes: { currency: string; volume: number; count: number }[];
}

export interface AdminOverview {
  counters: {
    users: number;
    kycPending: number;
    kycVerified: number;
    kycRejected: number;
    wallets: number;
    blockedWallets: number;
    transactionsToday: number;
    failedToday: number;
  };
  balances: { currency: string; total: number; walletCount: number }[];
  last30Days: {
    currency: string;
    deposits: number;
    withdrawals: number;
    transfers: number;
    successCount: number;
    failedCount: number;
  }[];
  daily: { day: string; currency: string; volume: number; successCount: number; failedCount: number }[];
  recent: AdminTransaction[];
}

export interface AdminUserRow {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  kycStatus: KycStatus;
  phone?: string;
  country?: string;
  city?: string;
  createdAt: string;
  walletCount: number;
  blockedWalletCount: number;
  transactionCount: number;
  lastActivityAt?: string;
}

export interface AdminUserDetail {
  user: User;
  wallets: Wallet[];
  recentTransactions: AdminTransaction[];
}

export interface AdminAuditRow {
  log: AuditLog;
  userEmail?: string;
  userName?: string;
}

export const KYC_LABELS: Record<KycStatus, string> = {
  PENDING: 'En attente',
  VERIFIED: 'Vérifié',
  REJECTED: 'Refusé',
};

export const TX_TYPE_LABELS: Record<TxType, string> = {
  DEPOSIT: 'Dépôt',
  WITHDRAWAL: 'Retrait',
  TRANSFER: 'Transfert',
};
