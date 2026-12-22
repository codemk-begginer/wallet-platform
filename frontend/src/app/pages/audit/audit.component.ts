import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ApiService, errorMessage } from '../../core/api.service';
import { AuditLog, Page } from '../../core/models';

const ACTION_LABELS: Record<string, string> = {
  USER_REGISTERED: 'Inscription',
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
};

@Component({
  selector: 'app-audit',
  imports: [DatePipe],
  template: `
    <h1>Journal d'activité</h1>
    <p class="muted">Toutes les actions effectuées sur votre compte sont tracées (date, action, objet concerné, adresse IP).</p>

    @if (error()) { <div class="alert error">{{ error() }}</div> }

    @if (page(); as p) {
      <div class="card">
        <table>
          <thead>
            <tr><th>Date</th><th>Action</th><th>Objet</th><th>Détails</th><th>IP</th></tr>
          </thead>
          <tbody>
            @for (log of p.items; track log.id) {
              <tr>
                <td>{{ log.createdAt | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
                <td><strong [class.amount-out]="log.action.includes('FAILED')">{{ label(log.action) }}</strong></td>
                <td class="mono small">{{ log.entityType ?? '' }} {{ log.entityId ?? '' }}</td>
                <td class="small">{{ log.details ?? '' }}</td>
                <td class="small muted">{{ log.ipAddress ?? '' }}</td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="muted">Aucune activité.</td></tr>
            }
          </tbody>
        </table>
        <div class="pager">
          <button class="btn ghost" (click)="load(p.page - 1)" [disabled]="p.page === 0">Précédent</button>
          <span>Page {{ p.page + 1 }} / {{ pages(p) }}</span>
          <button class="btn ghost" (click)="load(p.page + 1)" [disabled]="p.page + 1 >= pages(p)">Suivant</button>
        </div>
      </div>
    }
  `,
})
export class AuditComponent implements OnInit {
  private api = inject(ApiService);

  page = signal<Page<AuditLog> | null>(null);
  error = signal<string | null>(null);

  ngOnInit(): void {
    this.load(0);
  }

  label(action: string): string {
    return ACTION_LABELS[action] ?? action;
  }

  pages(p: Page<unknown>): number {
    return Math.max(1, Math.ceil(p.total / p.size));
  }

  load(page: number): void {
    this.api.audit(page, 50).subscribe({
      next: (p) => this.page.set(p),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
