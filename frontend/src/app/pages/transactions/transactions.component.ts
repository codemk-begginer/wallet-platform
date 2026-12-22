import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorMessage } from '../../core/api.service';
import { Page, Wallet, WalletTransaction } from '../../core/models';
import { TxTableComponent } from '../../shared/tx-table.component';

@Component({
  selector: 'app-transactions',
  imports: [FormsModule, TxTableComponent],
  template: `
    <h1>Historique des opérations</h1>

    <div class="card">
      <form class="row" (ngSubmit)="search(0)">
        <label>
          Portefeuille
          <select name="wallet" [(ngModel)]="walletId">
            <option [ngValue]="null">Tous</option>
            @for (w of wallets(); track w.id) { <option [ngValue]="w.id">{{ w.name }} ({{ w.currency }})</option> }
          </select>
        </label>
        <label>
          Type
          <select name="type" [(ngModel)]="txType">
            <option value="">Tous</option>
            <option value="DEPOSIT">Dépôt</option>
            <option value="WITHDRAWAL">Retrait</option>
            <option value="TRANSFER">Transfert</option>
          </select>
        </label>
        <label>
          Statut
          <select name="status" [(ngModel)]="status">
            <option value="">Tous</option>
            <option value="SUCCESS">Réussie</option>
            <option value="FAILED">Échouée</option>
          </select>
        </label>
        <button class="btn" type="submit">Filtrer</button>
      </form>

      <form class="row lookup" (ngSubmit)="lookup()">
        <label>Rechercher une référence <input name="ref" [(ngModel)]="reference" placeholder="TX-20261221-XXXXXXXX" class="mono" /></label>
        <button class="btn ghost" type="submit" [disabled]="!reference.trim()">Rechercher</button>
      </form>
    </div>

    @if (error()) { <div class="alert error">{{ error() }}</div> }

    @if (page(); as p) {
      <div class="card">
        <app-tx-table [transactions]="p.items" [wallets]="wallets()" />
        <div class="pager">
          <span class="muted small">{{ p.total }} opération(s)</span>
          <button class="btn ghost" (click)="search(p.page - 1)" [disabled]="p.page === 0">Précédent</button>
          <span>Page {{ p.page + 1 }} / {{ pages(p) }}</span>
          <button class="btn ghost" (click)="search(p.page + 1)" [disabled]="p.page + 1 >= pages(p)">Suivant</button>
        </div>
      </div>
    }
  `,
  styles: `.lookup { margin-top: 14px; padding-top: 14px; border-top: 1px solid #e2e8f0; }`,
})
export class TransactionsComponent implements OnInit {
  private api = inject(ApiService);

  wallets = signal<Wallet[]>([]);
  page = signal<Page<WalletTransaction> | null>(null);
  error = signal<string | null>(null);

  walletId: number | null = null;
  txType = '';
  status = '';
  reference = '';

  ngOnInit(): void {
    this.api.wallets().subscribe((ws) => this.wallets.set(ws));
    this.search(0);
  }

  pages(p: Page<unknown>): number {
    return Math.max(1, Math.ceil(p.total / p.size));
  }

  search(page: number): void {
    this.error.set(null);
    this.api
      .history({ walletId: this.walletId, txType: this.txType, status: this.status, page, size: 20 })
      .subscribe({
        next: (p) => this.page.set(p),
        error: (e) => this.error.set(errorMessage(e)),
      });
  }

  lookup(): void {
    this.error.set(null);
    this.api.byReference(this.reference.trim()).subscribe({
      next: (tx) => this.page.set({ items: [tx], page: 0, size: 1, total: 1 }),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
