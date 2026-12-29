import { Injectable, signal } from '@angular/core';

export type NotifyKind = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  kind: NotifyKind;
  title: string;
  message?: string;
}

export interface ResultDetail {
  label: string;
  value: string;
  mono?: boolean;
}

export interface ResultDialog {
  kind: 'success' | 'error';
  title: string;
  message: string;
  amount?: string;
  details: ResultDetail[];
}

/**
 * Pop-ups de retour après les actions importantes :
 * - `toast` : notification courte en haut à droite (création, plafonds, statut, connexion…) ;
 * - `result` : fenêtre de résultat pour les opérations financières (dépôt, retrait, transfert).
 */
@Injectable({ providedIn: 'root' })
export class NotifyService {
  private nextId = 1;
  readonly toasts = signal<Toast[]>([]);
  readonly dialog = signal<ResultDialog | null>(null);

  success(title: string, message?: string): void {
    this.push('success', title, message);
  }

  error(title: string, message?: string): void {
    this.push('error', title, message, 7000);
  }

  info(title: string, message?: string): void {
    this.push('info', title, message);
  }

  dismiss(id: number): void {
    this.toasts.update((list) => list.filter((t) => t.id !== id));
  }

  result(dialog: ResultDialog): void {
    this.dialog.set(dialog);
  }

  closeResult(): void {
    this.dialog.set(null);
  }

  private push(kind: NotifyKind, title: string, message?: string, duration = 4500): void {
    const id = this.nextId++;
    this.toasts.update((list) => [...list.slice(-3), { id, kind, title, message }]);
    setTimeout(() => this.dismiss(id), duration);
  }
}

export function formatAmount(amount: number, currency: string): string {
  return `${amount.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}
