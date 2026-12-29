export const ACTION_LABELS: Record<string, string> = {
  USER_REGISTERED: 'Inscription',
  USER_REGISTERED_KYC: 'Inscription avec dossier KYC',
  LOGIN_SUCCESS: 'Connexion réussie',
  LOGIN_FAILED: 'Échec de connexion',
  WALLET_CREATED: 'Création de portefeuille',
  LIMITS_UPDATED: 'Modification des plafonds',
  WALLET_STATUS_CHANGED: 'Changement de statut',
  DEPOSIT: 'Dépôt',
  WITHDRAWAL: 'Retrait',
  TRANSFER: 'Transfert émis',
  TRANSFER_RECEIVED: 'Transfert reçu',
  TX_FAILED: 'Opération refusée',
  KYC_VERIFIED: 'Dossier KYC validé',
  KYC_REJECTED: 'Dossier KYC refusé',
  WALLET_BLOCKED_BY_ADMIN: 'Portefeuille bloqué par l’admin',
  WALLET_ACTIVE_BY_ADMIN: 'Portefeuille débloqué par l’admin',
  ADMIN_CREATED: 'Compte administrateur créé',
  ADMIN_PROMOTED: 'Promotion administrateur',
  ADMIN_KYC_VERIFIED: 'Admin : KYC validé',
  ADMIN_KYC_REJECTED: 'Admin : KYC refusé',
  ADMIN_WALLET_BLOCKED: 'Admin : blocage de portefeuille',
  ADMIN_WALLET_ACTIVE: 'Admin : déblocage de portefeuille',
};

export function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

/** Classe de couleur du badge d'action dans les journaux. */
export function actionTone(action: string): string {
  if (action === 'LOGIN_FAILED' || action === 'TX_FAILED' || action.endsWith('REJECTED') || action.includes('BLOCKED')) return 'FAILED';
  if (action.startsWith('ADMIN')) return 'ADMIN';
  return 'SUCCESS';
}
