import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AdminApiService, AdminTxFilters } from '../../core/admin-api.service';
import { errorMessage } from '../../core/api.service';
import { AdminTransactionPage } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { AdminTxTableComponent } from '../../shared/admin-tx-table.component';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-admin-transactions',
  imports: [DecimalPipe, FormsModule, AdminTxTableComponent],
  template: `
    <div class="page-header">
      <div>
        <p class="eyebrow">Supervision</p>
        <h1>Toutes les transactions</h1>
      </div>
    </div>
    <p class="muted intro">Dépôts, retraits et transferts de tous les utilisateurs, y compris les tentatives refusées.</p>

    @if (userId) {
      <div class="scope">
        Filtré sur l'utilisateur n° <strong>{{ userId }}</strong>
        <button class="btn ghost small-btn" (click)="clearUser()">Voir tous les utilisateurs</button>
      </div>
    }

    <div class="card data-card">
      <form class="table-toolbar" (ngSubmit)="search()">
        <div class="filters">
          <label>Recherche
            <input name="q" [(ngModel)]="f.q" placeholder="Référence, nom ou email" class="search" />
          </label>
          <label>Type
            <select name="txType" [(ngModel)]="f.txType">
              <option value="">Tous</option>
              <option value="DEPOSIT">Dépôt</option>
              <option value="WITHDRAWAL">Retrait</option>
              <option value="TRANSFER">Transfert</option>
            </select>
          </label>
          <label>Statut
            <select name="status" [(ngModel)]="f.status">
              <option value="">Tous</option>
              <option value="SUCCESS">Réussie</option>
              <option value="FAILED">Échouée</option>
            </select>
          </label>
          <label>Devise
            <select name="currency" [(ngModel)]="f.currency">
              <option value="">Toutes</option>
              <option value="XAF">XAF</option>
              <option value="EUR">EUR</option>
              <option value="USD">USD</option>
            </select>
          </label>
          <label>Du <input type="date" name="from" [(ngModel)]="f.from" /></label>
          <label>Au <input type="date" name="to" [(ngModel)]="f.to" /></label>
        </div>
        <div class="toolbar-actions">
          <button type="button" class="btn ghost" (click)="reset()">Réinitialiser</button>
          <button class="btn" type="submit" [disabled]="loading()">Filtrer</button>
        </div>
      </form>

      @if (data(); as d) {
        <div class="summary">
          <span><strong>{{ d.total }}</strong> opération(s)</span>
          @for (v of d.volumes; track v.currency) {
            <span class="chip">{{ v.currency }} · {{ v.volume | number: '1.2-2' }} réussi · {{ v.count }} op.</span>
          }
        </div>
      }

      <div class="table-body">
        @if (error()) {
          <div class="alert error">{{ error() }}</div>
        } @else {
          @if (data(); as d) {
            <app-admin-tx-table [rows]="d.items" />
          } @else {
            <p class="muted">Chargement…</p>
          }
        }
      </div>

      @if (data(); as d) {
        <div class="table-footer pager">
          <button class="btn ghost" (click)="load(d.page - 1)" [disabled]="d.page === 0 || loading()">Précédent</button>
          <span>Page {{ d.page + 1 }} / {{ pages(d) }}</span>
          <button class="btn ghost" (click)="load(d.page + 1)" [disabled]="d.page + 1 >= pages(d) || loading()">Suivant</button>
        </div>
      }
    </div>
  `,
  styles: `
    .intro { margin: -10px 0 18px; }
    .search { width: 230px; }
    .toolbar-actions { display: flex; gap: 8px; }
    .summary { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; padding: 10px 18px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
    .chip { padding: 3px 10px; border-radius: 999px; background: #eef3f8; color: #173a63; font-weight: 600; font-size: 12px; }
    .table-body { padding: 4px 18px 12px; }
    .pager { margin-top: 0; }
    .scope { display: flex; align-items: center; gap: 12px; padding: 10px 14px; margin-bottom: 14px; background: #eef3f8; border-left: 3px solid #173a63; }
    .small-btn { padding: 4px 10px; font-size: 12px; }
  `,
})
export class AdminTransactionsComponent implements OnInit {
  private admin = inject(AdminApiService);
  private notify = inject(NotifyService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  f = { q: '', txType: '', status: '', currency: '', from: '', to: '' };
  userId: number | null = null;
  data = signal<AdminTransactionPage | null>(null);
  error = signal<string | null>(null);
  loading = signal(false);

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    this.f.status = qp.get('status') ?? '';
    this.f.q = qp.get('q') ?? '';
    const uid = Number(qp.get('userId'));
    this.userId = uid > 0 ? uid : null;
    this.load(0);
  }

  pages(p: { total: number; size: number }): number {
    return Math.max(1, Math.ceil(p.total / p.size));
  }

  search(): void {
    if (this.f.from && this.f.to && this.f.from > this.f.to) {
      this.notify.error('Période invalide', 'La date de début doit précéder la date de fin.');
      return;
    }
    this.load(0);
  }

  reset(): void {
    this.f = { q: '', txType: '', status: '', currency: '', from: '', to: '' };
    this.load(0);
  }

  clearUser(): void {
    this.userId = null;
    this.router.navigate([], { queryParams: {} });
    this.load(0);
  }

  load(page: number): void {
    const filters: AdminTxFilters = { ...this.f, userId: this.userId, page, size: PAGE_SIZE };
    this.loading.set(true);
    this.error.set(null);
    this.admin.transactions(filters).subscribe({
      next: (d) => {
        this.data.set(d);
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.notify.error('Recherche impossible', errorMessage(e));
        this.loading.set(false);
      },
    });
  }
}
