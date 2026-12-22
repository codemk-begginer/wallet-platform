import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { TX_TYPE_LABELS, Wallet, WalletTransaction } from '../core/models';

@Component({
  selector: 'app-tx-table',
  imports: [DatePipe, DecimalPipe],
  template: `
    @if (transactions().length === 0) {
      <p class="muted">Aucune opération.</p>
    } @else {
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Référence</th>
            <th>Type</th>
            <th>Source → Destination</th>
            <th>Description</th>
            <th>Statut</th>
            <th class="num">Montant</th>
          </tr>
        </thead>
        <tbody>
          @for (tx of transactions(); track tx.id) {
            <tr>
              <td>{{ tx.createdAt | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
              <td class="mono small">{{ tx.reference }}</td>
              <td><span class="badge" [class]="tx.txType">{{ labels[tx.txType] }}</span></td>
              <td class="small">{{ walletLabel(tx.sourceWalletId) }} → {{ walletLabel(tx.targetWalletId) }}</td>
              <td class="small">
                {{ tx.description ?? '' }}
                @if (tx.failureReason) {
                  <div class="amount-out">{{ tx.failureReason }}</div>
                }
              </td>
              <td><span class="badge" [class]="tx.status">{{ tx.status === 'SUCCESS' ? 'Réussie' : 'Échouée' }}</span></td>
              <td class="num" [class]="direction(tx)">
                {{ direction(tx) === 'amount-in' ? '+' : direction(tx) === 'amount-out' ? '−' : '' }}{{ tx.amount | number: '1.2-2' }} {{ tx.currency }}
              </td>
            </tr>
          }
        </tbody>
      </table>
    }
  `,
})
export class TxTableComponent {
  transactions = input.required<WalletTransaction[]>();
  wallets = input<Wallet[]>([]);
  /** Si défini, le sens (+/−) est calculé par rapport à ce portefeuille. */
  perspectiveWalletId = input<number | null>(null);

  labels = TX_TYPE_LABELS;
  private myIds = computed(() => new Set(this.wallets().map((w) => w.id)));
  private names = computed(() => new Map(this.wallets().map((w) => [w.id, w.name])));

  walletLabel(id?: number): string {
    if (id === undefined || id === null) return 'Externe';
    return this.names().get(id) ?? `#${id}`;
  }

  direction(tx: WalletTransaction): string {
    if (tx.status === 'FAILED') return 'muted';
    const pov = this.perspectiveWalletId();
    const incoming = pov !== null ? tx.targetWalletId === pov : tx.targetWalletId !== undefined && this.myIds().has(tx.targetWalletId);
    const outgoing = pov !== null ? tx.sourceWalletId === pov : tx.sourceWalletId !== undefined && this.myIds().has(tx.sourceWalletId);
    if (incoming && !outgoing) return 'amount-in';
    if (outgoing && !incoming) return 'amount-out';
    return '';
  }
}
