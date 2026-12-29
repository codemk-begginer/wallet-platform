import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AdminApiService } from '../../core/admin-api.service';
import { errorMessage } from '../../core/api.service';
import { AdminUserRow, KYC_LABELS, Page } from '../../core/models';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-admin-users',
  imports: [DatePipe, FormsModule],
  template: `
    <div class="page-header">
      <div>
        <p class="eyebrow">Supervision</p>
        <h1>Utilisateurs &amp; KYC</h1>
      </div>
    </div>
    <p class="muted intro">Les dossiers en attente de vérification apparaissent en premier. Cliquez sur un utilisateur pour examiner ses pièces.</p>

    <div class="card data-card">
      <form class="table-toolbar" (ngSubmit)="load(0)">
        <div class="filters">
          <label>Recherche
            <input name="q" [(ngModel)]="q" placeholder="Nom, email ou téléphone" class="search" />
          </label>
          <label>Statut KYC
            <select name="kyc" [(ngModel)]="kyc" (ngModelChange)="load(0)">
              <option value="">Tous</option>
              <option value="PENDING">En attente</option>
              <option value="VERIFIED">Vérifié</option>
              <option value="REJECTED">Refusé</option>
            </select>
          </label>
          <label>Rôle
            <select name="role" [(ngModel)]="role" (ngModelChange)="load(0)">
              <option value="">Tous</option>
              <option value="USER">Utilisateur</option>
              <option value="ADMIN">Administrateur</option>
            </select>
          </label>
        </div>
        <button class="btn" type="submit">Rechercher</button>
      </form>

      <div class="table-body">
        @if (error()) {
          <div class="alert error">{{ error() }}</div>
        } @else {
          @if (page(); as p) {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Utilisateur</th>
                  <th>Localisation</th>
                  <th>KYC</th>
                  <th>Rôle</th>
                  <th class="num">Portefeuilles</th>
                  <th class="num">Opérations</th>
                  <th>Dernière opération</th>
                  <th>Inscrit le</th>
                </tr>
              </thead>
              <tbody>
                @for (u of p.items; track u.id) {
                  <tr class="clickable-row" (click)="open(u)">
                    <td>
                      <strong>{{ u.fullName }}</strong>
                      <span class="muted small block">{{ u.email }}</span>
                    </td>
                    <td class="small">{{ place(u) }}</td>
                    <td><span class="badge" [class]="u.kycStatus">{{ kycLabels[u.kycStatus] }}</span></td>
                    <td><span class="badge" [class]="u.role">{{ u.role === 'ADMIN' ? 'Admin' : 'Utilisateur' }}</span></td>
                    <td class="num">
                      {{ u.walletCount }}
                      @if (u.blockedWalletCount > 0) { <span class="amount-out small block">{{ u.blockedWalletCount }} bloqué(s)</span> }
                    </td>
                    <td class="num">{{ u.transactionCount }}</td>
                    <td class="small">{{ u.lastActivityAt ? (u.lastActivityAt | date: 'dd/MM/yyyy HH:mm') : '—' }}</td>
                    <td class="small">{{ u.createdAt | date: 'dd/MM/yyyy' }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="8" class="muted">Aucun utilisateur ne correspond.</td></tr>
                }
              </tbody>
            </table>
          </div>
          } @else {
            <p class="muted">Chargement…</p>
          }
        }
      </div>

      @if (page(); as p) {
        <div class="table-footer pager">
          <span class="muted small total">{{ p.total }} compte(s)</span>
          <button class="btn ghost" (click)="load(p.page - 1)" [disabled]="p.page === 0">Précédent</button>
          <span>Page {{ p.page + 1 }} / {{ pages(p) }}</span>
          <button class="btn ghost" (click)="load(p.page + 1)" [disabled]="p.page + 1 >= pages(p)">Suivant</button>
        </div>
      }
    </div>
  `,
  styles: `
    .intro { margin: -10px 0 18px; }
    .search { width: 240px; }
    .table-body { padding: 4px 18px 12px; }
    .block { display: block; }
    .pager { margin-top: 0; }
    .total { margin-right: auto; }
  `,
})
export class AdminUsersComponent implements OnInit {
  private admin = inject(AdminApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  kycLabels = KYC_LABELS;
  q = '';
  kyc = '';
  role = '';
  page = signal<Page<AdminUserRow> | null>(null);
  error = signal<string | null>(null);

  ngOnInit(): void {
    this.kyc = this.route.snapshot.queryParamMap.get('kyc') ?? '';
    this.load(0);
  }

  pages(p: Page<unknown>): number {
    return Math.max(1, Math.ceil(p.total / p.size));
  }

  place(u: AdminUserRow): string {
    return [u.city, u.country].filter((v) => !!v).join(', ') || '—';
  }

  open(u: AdminUserRow): void {
    this.router.navigate(['/admin/users', u.id]);
  }

  load(page: number): void {
    this.error.set(null);
    this.admin.users({ q: this.q, kyc: this.kyc, role: this.role, page, size: PAGE_SIZE }).subscribe({
      next: (p) => this.page.set(p),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
