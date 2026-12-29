import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { ApiService, errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { DashboardSummary, Wallet } from '../../core/models';
import { TxTableComponent } from '../../shared/tx-table.component';

interface ChartDay {
  day: string;
  label: string;
  incoming: number;
  outgoing: number;
}

@Component({
  selector: 'app-dashboard',
  imports: [DecimalPipe, RouterLink, TxTableComponent],
  template: `
    <div class="dashboard-heading">
      <div class="heading-text">
        <p class="eyebrow">Vue d'ensemble</p>
        <h1>Bonjour{{ firstName() ? ', ' + firstName() : '' }}, voici votre activité.</h1>
        <p class="heading-copy">Suivez vos soldes et vos opérations simulées en un coup d'œil.</p>
        <div class="heading-actions">
          <a class="btn ghost" routerLink="/app/wallets">Mes portefeuilles</a>
          <a class="btn" routerLink="/app/transfer">Faire un transfert</a>
        </div>
      </div>
    </div>

    @if (auth.user()?.kycStatus; as kyc) {
      @if (kyc !== 'VERIFIED') {
        <div class="kyc-note" [class.rejected]="kyc === 'REJECTED'">
          @if (kyc === 'PENDING') {
            <strong>Dossier KYC en cours de vérification.</strong>
            <span>Un administrateur va contrôler vos pièces d'identité. Vous pouvez déjà utiliser la plateforme.</span>
          } @else {
            <strong>Dossier KYC refusé.</strong>
            <span>Motif : {{ auth.user()?.kycRejectionReason || 'non précisé' }}</span>
          }
        </div>
      }
    }

    @if (error()) { <div class="alert error">{{ error() }}</div> }

    @if (summary(); as s) {
      @if (s.walletCount === 0) {
        <div class="card welcome">
          <img src="/images/empty-wallet.jpg" alt="Portefeuille vide" />
          <div>
            <h2>Bienvenue sur KoraPay !</h2>
            <p class="muted">Vous n'avez pas encore de portefeuille. Créez-en un pour commencer à simuler dépôts, retraits et transferts.</p>
            <a class="btn" routerLink="/app/wallets">Créer mon premier portefeuille</a>
          </div>
        </div>
      }

      <div class="grid">
        @for (b of s.balances; track b.currency) {
          <div class="card kpi">
            <div class="kpi-label">
              <span class="kpi-dot"></span>
              <span>Solde total disponible</span>
            </div>
            <strong>{{ b.total | number: '1.2-2' }} <small>{{ b.currency }}</small></strong>
            <span class="muted small">{{ b.walletCount }} portefeuille(s) actif(s)</span>
          </div>
        }
        <div class="card kpi">
          <div class="kpi-label">
            <span class="kpi-dot blue"></span>
            <span>Portefeuilles</span>
          </div>
          <strong>{{ s.walletCount }}</strong>
          <span class="muted small">dont {{ s.blockedWalletCount }} bloqué(s)</span>
        </div>
      </div>

      @if (wallets().length > 0) {
        <div class="card accounts-card">
          <div class="section-heading">
            <div>
              <p class="eyebrow">Comptes</p>
              <h2>Solde disponible par portefeuille</h2>
            </div>
            <a routerLink="/app/wallets">Gérer mes portefeuilles →</a>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Portefeuille</th>
                  <th>Devise</th>
                  <th>Statut</th>
                  <th class="num">Plafond / op.</th>
                  <th class="num">Plafond jour</th>
                  <th class="num">Solde disponible</th>
                </tr>
              </thead>
              <tbody>
                @for (w of wallets(); track w.id) {
                  <tr class="wallet-row" [routerLink]="['/app/wallets', w.id]">
                    <td>
                      <strong>{{ w.name }}</strong>
                      <span class="muted small mono wallet-num">N° {{ w.id }}</span>
                    </td>
                    <td><span class="currency-code">{{ w.currency }}</span></td>
                    <td><span class="badge" [class]="w.status">{{ w.status === 'ACTIVE' ? 'Actif' : 'Bloqué' }}</span></td>
                    <td class="num muted">{{ w.perTransactionLimit | number: '1.0-2' }} {{ w.currency }}</td>
                    <td class="num muted">{{ w.dailyLimit | number: '1.0-2' }} {{ w.currency }}</td>
                    <td class="num"><strong>{{ w.balance | number: '1.2-2' }} {{ w.currency }}</strong></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      @if (s.last30Days.length > 0) {
        <div class="card activity-card">
          <div class="section-heading">
            <div>
              <p class="eyebrow">Résultats récents</p>
              <h2>Activité des 30 derniers jours</h2>
            </div>
            <span class="period">30 jours</span>
          </div>
          <table>
            <thead>
              <tr>
                <th>Devise</th>
                <th class="num">Dépôts</th>
                <th class="num">Retraits</th>
                <th class="num">Transferts reçus</th>
                <th class="num">Transferts émis</th>
                <th class="num">Opérations réussies</th>
                <th class="num">Échecs</th>
              </tr>
            </thead>
            <tbody>
              @for (st of s.last30Days; track st.currency) {
                <tr>
                  <td><strong>{{ st.currency }}</strong></td>
                  <td class="num amount-in">{{ st.deposits | number: '1.2-2' }}</td>
                  <td class="num amount-out">{{ st.withdrawals | number: '1.2-2' }}</td>
                  <td class="num amount-in">{{ st.transfersIn | number: '1.2-2' }}</td>
                  <td class="num amount-out">{{ st.transfersOut | number: '1.2-2' }}</td>
                  <td class="num">{{ st.successCount }}</td>
                  <td class="num">{{ st.failedCount }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      @if (currencies().length > 0) {
        <div class="card chart-card">
          <div class="section-heading">
            <div>
              <p class="eyebrow">Mouvements</p>
              <h2>Flux des 7 derniers jours</h2>
            </div>
            <select [value]="currency()" (change)="currency.set($any($event.target).value)">
              @for (c of currencies(); track c) { <option [value]="c">{{ c }}</option> }
            </select>
          </div>
          <div class="chart">
            @for (d of chart(); track d.day) {
              <div class="col" [title]="d.day + ' : +' + d.incoming + ' / −' + d.outgoing">
                <div class="bars">
                  <div class="bar in" [style.height.%]="pct(d.incoming)"></div>
                  <div class="bar out" [style.height.%]="pct(d.outgoing)"></div>
                </div>
                <span class="small muted">{{ d.label }}</span>
              </div>
            }
          </div>
          <div class="chart-legend">
            <span><i class="dot in"></i>Entrées</span>
            <span><i class="dot out"></i>Sorties</span>
          </div>
        </div>
      }

      <div class="card recent-card">
        <div class="section-heading">
          <div>
            <p class="eyebrow">Historique</p>
            <h2>Dernières opérations</h2>
          </div>
          <a routerLink="/app/transactions">Tout l'historique →</a>
        </div>
        <app-tx-table [transactions]="s.recent" [wallets]="wallets()" />
      </div>
    }
  `,
  styles: `
    :host { font-family: 'Manrope Variable', 'Segoe UI', sans-serif; }
    .dashboard-heading { position: relative; display: flex; align-items: center; min-height: 210px; margin-bottom: 22px; padding: 28px 32px; border: 1px solid #dfe5ec; border-radius: 3px; overflow: hidden;
      background: linear-gradient(90deg, #ffffff 0%, rgba(255,255,255,.96) 38%, rgba(255,255,255,.55) 62%, rgba(255,255,255,0) 82%), url('/images/dashboard-hero.jpg') right center / cover no-repeat; }
    .heading-text { max-width: 560px; }
    .dashboard-heading h1 { margin: 4px 0 8px; font-size: clamp(28px, 3vw, 38px); line-height: 1.15; }
    .heading-copy { margin: 0 0 18px; color: #64748b; font-size: 15px; }
    .heading-actions { display: flex; gap: 10px; flex-wrap: wrap; }
    .kyc-note { display: flex; gap: 8px; flex-wrap: wrap; padding: 10px 14px; margin-bottom: 18px; background: #eef3f8; border-left: 3px solid #173a63; color: #172033; font-size: 13px; }
    .kyc-note.rejected { background: #fef2f2; border-left-color: #dc2626; color: #991b1b; }
    .welcome { display: flex; align-items: center; gap: 22px; }
    .welcome img { width: 180px; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 3px; border: 1px solid #dfe5ec; }
    .welcome p { margin: 0 0 14px; max-width: 520px; }
    .eyebrow { margin: 0; color: #007a5e; font-size: 11px; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; }
    .kpi { position: relative; display: flex; flex-direction: column; gap: 8px; min-height: 150px; justify-content: center; border-top: 3px solid #007a5e; }
    .kpi-label { display: flex; align-items: center; gap: 8px; color: #64748b; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; }
    .kpi-dot { width: 8px; height: 8px; border-radius: 50%; background: #007a5e; }
    .kpi-dot.blue { background: #173a63; }
    .kpi strong { font-size: clamp(26px, 3vw, 34px); line-height: 1; letter-spacing: -.04em; }
    .kpi strong small { font-size: 13px; color: #64748b; letter-spacing: 0; }
    .section-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; margin-bottom: 18px; }
    .section-heading h2 { margin: 5px 0 0; font-size: 19px; letter-spacing: -.02em; }
    .period { padding: 6px 10px; background: #eff5f3; color: #007a5e; border-radius: 999px; font-size: 12px; font-weight: 700; }
    .chart-card { padding-bottom: 14px; }
    .chart { display: flex; gap: 12px; align-items: flex-end; height: 180px; padding-top: 8px; }
    .col { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 6px; height: 100%; }
    .bars { flex: 1; width: 100%; display: flex; gap: 4px; align-items: flex-end; justify-content: center; }
    .bar { width: 40%; max-width: 28px; border-radius: 5px 5px 0 0; min-height: 2px; }
    .bar.in, .dot.in { background: #007a5e; }
    .bar.out, .dot.out { background: #ce1126; }
    .chart-legend { display: flex; gap: 20px; color: #64748b; font-size: 12px; margin-top: 12px; }
    .chart-legend span { display: inline-flex; align-items: center; gap: 6px; }
    .dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; }
    .recent-card a, .accounts-card a { color: #173a63; font-size: 13px; font-weight: 700; text-decoration: none; }
    .table-wrap { width: 100%; overflow-x: auto; }
    .wallet-row { cursor: pointer; }
    .wallet-row:hover td { background: #f8fafc; }
    .wallet-num { margin-left: 8px; }
    .currency-code { font-size: 12px; font-weight: 700; color: #334155; }
    .accounts-card tbody tr:last-child td { border-bottom: none; }
    @media (max-width: 700px) {
      .dashboard-heading { align-items: flex-start; flex-direction: column; padding: 22px 18px; background: #fff; }
      .welcome { flex-direction: column; align-items: flex-start; }
      .heading-actions { width: 100%; }
      .heading-actions .btn { flex: 1; text-align: center; }
      .section-heading { align-items: center; }
    }
  `,
})
export class DashboardComponent implements OnInit {
  private api = inject(ApiService);
  auth = inject(AuthService);

  firstName = computed(() => this.auth.user()?.fullName?.split(' ')[0] ?? '');
  summary = signal<DashboardSummary | null>(null);
  wallets = signal<Wallet[]>([]);
  error = signal<string | null>(null);
  currency = signal<string>('');

  currencies = computed(() => (this.summary()?.balances ?? []).map((b) => b.currency));

  chart = computed<ChartDay[]>(() => {
    const points = (this.summary()?.daily ?? []).filter((p) => p.currency === this.currency());
    const days: ChartDay[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const p = points.find((x) => x.day === key);
      days.push({
        day: key,
        label: d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit' }),
        incoming: p?.incoming ?? 0,
        outgoing: p?.outgoing ?? 0,
      });
    }
    return days;
  });

  private max = computed(() => Math.max(1, ...this.chart().flatMap((d) => [d.incoming, d.outgoing])));

  pct(v: number): number {
    return (v / this.max()) * 100;
  }

  ngOnInit(): void {
    this.auth.refreshUser().subscribe({ error: () => undefined });
    forkJoin({ summary: this.api.dashboard(), wallets: this.api.wallets() }).subscribe({
      next: ({ summary, wallets }) => {
        this.summary.set(summary);
        this.wallets.set(wallets);
        this.currency.set(summary.balances[0]?.currency ?? '');
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
