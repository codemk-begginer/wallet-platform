import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/admin-api.service';
import { errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { AdminOverview } from '../../core/models';
import { AdminTxTableComponent } from '../../shared/admin-tx-table.component';

interface ChartDay {
  day: string;
  label: string;
  volume: number;
  success: number;
  failed: number;
}

@Component({
  selector: 'app-admin-dashboard',
  imports: [DecimalPipe, RouterLink, AdminTxTableComponent],
  template: `
    <div class="admin-hero">
      <div class="hero-text">
        <p class="eyebrow">Supervision</p>
        <h1>Bonjour {{ firstName() }}, voici l'état de la plateforme.</h1>
        <p class="hero-copy">Toutes les opérations des utilisateurs, les dossiers KYC et les portefeuilles, au même endroit.</p>
        <div class="hero-actions">
          <a class="btn ghost" routerLink="/admin/users" [queryParams]="{ kyc: 'PENDING' }">Dossiers KYC à traiter</a>
          <a class="btn" routerLink="/admin/transactions">Toutes les transactions</a>
        </div>
      </div>
    </div>

    @if (error()) { <div class="alert error">{{ error() }}</div> }

    @if (data(); as d) {
      <div class="grid kpis">
        <a class="card kpi navy" routerLink="/admin/users">
          <span class="kpi-label">Utilisateurs</span>
          <strong>{{ d.counters.users }}</strong>
          <span class="muted small">{{ d.counters.kycVerified }} vérifié(s) · {{ d.counters.kycRejected }} refusé(s)</span>
        </a>
        <a class="card kpi gold" routerLink="/admin/users" [queryParams]="{ kyc: 'PENDING' }">
          <span class="kpi-label">KYC en attente</span>
          <strong>{{ d.counters.kycPending }}</strong>
          <span class="muted small">{{ d.counters.kycPending > 0 ? 'À examiner' : 'Aucun dossier en attente' }}</span>
        </a>
        <div class="card kpi">
          <span class="kpi-label">Portefeuilles</span>
          <strong>{{ d.counters.wallets }}</strong>
          <span class="muted small">dont {{ d.counters.blockedWallets }} bloqué(s)</span>
        </div>
        <a class="card kpi red" routerLink="/admin/transactions" [queryParams]="{ status: 'FAILED' }">
          <span class="kpi-label">Opérations aujourd'hui</span>
          <strong>{{ d.counters.transactionsToday }}</strong>
          <span class="muted small">dont {{ d.counters.failedToday }} refusée(s)</span>
        </a>
      </div>

      @if (d.balances.length > 0) {
        <div class="card">
          <div class="section-heading">
            <div>
              <p class="eyebrow">Encours</p>
              <h2>Fonds simulés détenus par devise</h2>
            </div>
          </div>
          <div class="balances">
            @for (b of d.balances; track b.currency) {
              <div class="balance">
                <span class="currency">{{ b.currency }}</span>
                <strong>{{ b.total | number: '1.2-2' }}</strong>
                <span class="muted small">sur {{ b.walletCount }} portefeuille(s)</span>
              </div>
            }
          </div>
        </div>
      }

      <div class="two-cols">
        <div class="card">
          <div class="section-heading">
            <div>
              <p class="eyebrow">30 derniers jours</p>
              <h2>Volumes par devise</h2>
            </div>
          </div>
          @if (d.last30Days.length === 0) {
            <p class="muted">Aucune opération sur la période.</p>
          } @else {
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Devise</th>
                    <th class="num">Dépôts</th>
                    <th class="num">Retraits</th>
                    <th class="num">Transferts</th>
                    <th class="num">Réussies</th>
                    <th class="num">Échecs</th>
                  </tr>
                </thead>
                <tbody>
                  @for (st of d.last30Days; track st.currency) {
                    <tr>
                      <td><strong>{{ st.currency }}</strong></td>
                      <td class="num amount-in">{{ st.deposits | number: '1.2-2' }}</td>
                      <td class="num amount-out">{{ st.withdrawals | number: '1.2-2' }}</td>
                      <td class="num">{{ st.transfers | number: '1.2-2' }}</td>
                      <td class="num">{{ st.successCount }}</td>
                      <td class="num" [class.amount-out]="st.failedCount > 0">{{ st.failedCount }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>

        <div class="card">
          <div class="section-heading">
            <div>
              <p class="eyebrow">Activité</p>
              <h2>Volume des 7 derniers jours</h2>
            </div>
            @if (currencies().length > 0) {
              <select [value]="currency()" (change)="currency.set($any($event.target).value)">
                @for (c of currencies(); track c) { <option [value]="c">{{ c }}</option> }
              </select>
            }
          </div>
          <div class="chart">
            @for (day of chart(); track day.day) {
              <div class="col" [title]="day.day + ' : ' + day.volume + ' ' + currency() + ' — ' + day.success + ' réussie(s), ' + day.failed + ' échec(s)'">
                <span class="count small">{{ day.success + day.failed || '' }}</span>
                <div class="bars"><div class="bar" [style.height.%]="pct(day.volume)"></div></div>
                <span class="small muted">{{ day.label }}</span>
              </div>
            }
          </div>
          <p class="muted small legend">Hauteur : volume réussi · chiffre : nombre d'opérations (réussies + échouées).</p>
        </div>
      </div>

      <div class="card">
        <div class="section-heading">
          <div>
            <p class="eyebrow">En direct</p>
            <h2>Dernières opérations des utilisateurs</h2>
          </div>
          <a routerLink="/admin/transactions">Voir toutes les transactions →</a>
        </div>
        <app-admin-tx-table [rows]="d.recent" />
      </div>
    } @else if (!error()) {
      <p class="muted">Chargement…</p>
    }
  `,
  styles: `
    .admin-hero { display: flex; align-items: center; min-height: 210px; margin-bottom: 22px; padding: 28px 32px; border: 1px solid #dfe5ec; border-radius: 3px; overflow: hidden;
      background: linear-gradient(90deg, #ffffff 0%, rgba(255,255,255,.96) 40%, rgba(255,255,255,.5) 64%, rgba(255,255,255,0) 84%), url('/images/admin-hero.jpg') right center / cover no-repeat; }
    .hero-text { max-width: 580px; }
    .admin-hero h1 { margin: 4px 0 8px; font-size: clamp(26px, 3vw, 36px); line-height: 1.15; }
    .hero-copy { margin: 0 0 18px; color: #64748b; font-size: 15px; }
    .hero-actions { display: flex; gap: 10px; flex-wrap: wrap; }
    .kpis { grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); margin-bottom: 18px; }
    .kpis .card { margin-bottom: 0; }
    .balances { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
    .balance { display: flex; flex-direction: column; gap: 4px; padding: 14px 16px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 3px; }
    .balance strong { font-size: 24px; letter-spacing: -.03em; }
    .currency { font-size: 11px; font-weight: 800; letter-spacing: .1em; color: #173a63; }
    .two-cols { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 18px; }
    .chart { display: flex; gap: 10px; align-items: flex-end; height: 170px; }
    .col { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 5px; height: 100%; }
    .count { color: #173a63; font-weight: 700; min-height: 15px; }
    .bars { flex: 1; width: 100%; display: flex; align-items: flex-end; justify-content: center; }
    .bar { width: 56%; max-width: 30px; min-height: 2px; border-radius: 5px 5px 0 0; background: linear-gradient(180deg, #173a63, #2c5b8f); }
    .legend { margin: 10px 0 0; }
    @media (max-width: 1100px) { .two-cols { grid-template-columns: 1fr; } }
    @media (max-width: 700px) { .admin-hero { padding: 22px 18px; background: #fff; } }
  `,
})
export class AdminDashboardComponent implements OnInit {
  private admin = inject(AdminApiService);
  private auth = inject(AuthService);

  data = signal<AdminOverview | null>(null);
  error = signal<string | null>(null);
  currency = signal('');

  firstName = computed(() => this.auth.user()?.fullName?.split(' ')[0] ?? '');
  currencies = computed(() => [...new Set((this.data()?.daily ?? []).map((p) => p.currency))].sort());

  chart = computed<ChartDay[]>(() => {
    const points = (this.data()?.daily ?? []).filter((p) => p.currency === this.currency());
    const days: ChartDay[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const p = points.find((x) => x.day === key);
      days.push({
        day: key,
        label: d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit' }),
        volume: p?.volume ?? 0,
        success: p?.successCount ?? 0,
        failed: p?.failedCount ?? 0,
      });
    }
    return days;
  });

  private max = computed(() => Math.max(1, ...this.chart().map((d) => d.volume)));

  pct(v: number): number {
    return (v / this.max()) * 100;
  }

  ngOnInit(): void {
    this.admin.overview().subscribe({
      next: (d) => {
        this.data.set(d);
        this.currency.set(this.currencies()[0] ?? '');
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
