import { DecimalPipe } from '@angular/common';
import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';
import { Wallet, WalletTransaction } from '../../core/models';
import { NotifyService, formatAmount } from '../../core/notify.service';
import { showTxFailure, showTxSuccess } from '../../core/tx-result';
import { TxTableComponent } from '../../shared/tx-table.component';

@Component({
  selector: 'app-wallet-detail',
  imports: [DecimalPipe, FormsModule, RouterLink, TxTableComponent],
  template: `
    <a routerLink="/app/wallets" class="small">← Retour aux portefeuilles</a>

    @if (wallet(); as w) {
      <div class="page-header" style="margin-top: 10px">
        <h1>{{ w.name }} <span class="badge" [class]="w.status">{{ w.status === 'ACTIVE' ? 'Actif' : 'Bloqué' }}</span></h1>
        <button
          class="btn"
          [class.danger]="w.status === 'ACTIVE'"
          [class.success]="w.status !== 'ACTIVE'"
          [disabled]="busy() || w.blockedByAdmin"
          (click)="toggleStatus(w)">
          {{ w.status === 'ACTIVE' ? 'Bloquer le portefeuille' : 'Débloquer le portefeuille' }}
        </button>
      </div>

      @if (w.blockedByAdmin) {
        <div class="alert error">Ce portefeuille a été bloqué par un administrateur. Contactez le support pour le faire débloquer.</div>
      }

      <div class="grid">
        <div class="card kpi">
          <span class="muted">Solde disponible</span>
          <strong>{{ w.balance | number: '1.2-2' }} {{ w.currency }}</strong>
          <span class="small muted">Portefeuille n° {{ w.id }}</span>
        </div>
        <div class="card kpi">
          <span class="muted">Plafond par opération</span>
          <strong>{{ w.perTransactionLimit | number: '1.2-2' }} {{ w.currency }}</strong>
        </div>
        <div class="card kpi">
          <span class="muted">Plafond journalier (retraits + transferts)</span>
          <strong>{{ w.dailyLimit | number: '1.2-2' }} {{ w.currency }}</strong>
        </div>
      </div>

      <div class="grid two">
        <form class="card" (ngSubmit)="operate(w)">
          <h2>Simuler une opération</h2>
          <div class="row">
            <label>
              Type
              <select name="op" [(ngModel)]="op">
                <option value="deposit">Dépôt</option>
                <option value="withdraw">Retrait</option>
              </select>
            </label>
            <label>Montant ({{ w.currency }}) <input type="number" name="amount" [(ngModel)]="amount" min="0.01" step="0.01" required /></label>
          </div>
          <div class="row" style="margin-top: 10px">
            <label style="flex: 1">Description (facultatif) <input name="description" [(ngModel)]="description" maxlength="255" /></label>
            <button class="btn" type="submit" [disabled]="!amount || amount <= 0 || busy()">Valider</button>
          </div>
        </form>

        <form class="card" (ngSubmit)="saveLimits(w)">
          <h2>Plafonds de transaction</h2>
          <div class="row">
            <label>Par opération <input type="number" name="perTx" [(ngModel)]="perTx" min="1" step="0.01" /></label>
            <label>Journalier <input type="number" name="daily" [(ngModel)]="daily" min="1" step="0.01" /></label>
            <button class="btn ghost" type="submit" [disabled]="busy()">Enregistrer</button>
          </div>
        </form>
      </div>

      <div class="card">
        <h2>Historique de ce portefeuille</h2>
        <app-tx-table [transactions]="history()" [wallets]="[w]" [perspectiveWalletId]="w.id" />
      </div>
    } @else if (error()) {
      <div class="alert error">{{ error() }}</div>
    }
  `,
  styles: `
    .kpi { display: flex; flex-direction: column; gap: 6px; }
    .kpi strong { font-size: 20px; }
    .grid.two { grid-template-columns: repeat(auto-fit, minmax(360px, 1fr)); }
    h1 .badge { vertical-align: middle; margin-left: 8px; }
  `,
})
export class WalletDetailComponent implements OnInit {
  private api = inject(ApiService);
  private notify = inject(NotifyService);

  id = input.required<string>();
  wallet = signal<Wallet | null>(null);
  history = signal<WalletTransaction[]>([]);
  error = signal<string | null>(null);
  busy = signal(false);

  op: 'deposit' | 'withdraw' = 'deposit';
  amount: number | null = null;
  description = '';
  perTx = 0;
  daily = 0;

  ngOnInit(): void {
    this.reload();
  }

  private get walletId(): number {
    return Number(this.id());
  }

  reload(): void {
    this.api.wallet(this.walletId).subscribe({
      next: (w) => {
        this.wallet.set(w);
        this.perTx = w.perTransactionLimit;
        this.daily = w.dailyLimit;
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
    this.api.history({ walletId: this.walletId, size: 50 }).subscribe({
      next: (p) => this.history.set(p.items),
    });
  }

  operate(w: Wallet): void {
    const amount = Number(this.amount);
    const txType = this.op === 'deposit' ? 'DEPOSIT' : 'WITHDRAWAL';
    const call =
      this.op === 'deposit'
        ? this.api.deposit(this.walletId, amount, this.description || undefined)
        : this.api.withdraw(this.walletId, amount, this.description || undefined);
    this.busy.set(true);
    call.subscribe({
      next: (tx) => {
        this.busy.set(false);
        this.amount = null;
        this.description = '';
        const newBalance = w.balance + (txType === 'DEPOSIT' ? tx.amount : -tx.amount);
        showTxSuccess(this.notify, tx, [
          { label: 'Portefeuille', value: w.name },
          { label: 'Nouveau solde', value: formatAmount(newBalance, tx.currency) },
        ]);
        this.reload();
      },
      error: (e) => {
        this.busy.set(false);
        showTxFailure(this.notify, txType, amount, w.currency, e);
        this.reload();
      },
    });
  }

  saveLimits(w: Wallet): void {
    this.busy.set(true);
    this.api.updateLimits(w.id, Number(this.perTx), Number(this.daily)).subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.notify.success(
          'Plafonds mis à jour',
          `${formatAmount(updated.perTransactionLimit, updated.currency)} par opération, ${formatAmount(updated.dailyLimit, updated.currency)} par jour.`,
        );
        this.reload();
      },
      error: (e) => {
        this.busy.set(false);
        this.notify.error('Plafonds non modifiés', errorMessage(e));
        this.reload();
      },
    });
  }

  toggleStatus(w: Wallet): void {
    const next = w.status === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE';
    this.busy.set(true);
    this.api.updateStatus(w.id, next).subscribe({
      next: () => {
        this.busy.set(false);
        this.notify.success(
          next === 'BLOCKED' ? 'Portefeuille bloqué' : 'Portefeuille débloqué',
          next === 'BLOCKED' ? `« ${w.name} » n'accepte plus aucune opération.` : `« ${w.name} » est de nouveau utilisable.`,
        );
        this.reload();
      },
      error: (e) => {
        this.busy.set(false);
        this.notify.error('Changement de statut impossible', errorMessage(e));
      },
    });
  }
}
