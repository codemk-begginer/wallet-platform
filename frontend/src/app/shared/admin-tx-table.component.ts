import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AdminTransaction, TX_TYPE_LABELS } from '../core/models';

@Component({
  selector: 'app-admin-tx-table',
  imports: [DatePipe, DecimalPipe, RouterLink],
  template: `
    @if (rows().length === 0) {
      <p class="muted empty">Aucune opération ne correspond.</p>
    } @else {
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Référence</th>
              <th>Type</th>
              <th>Émetteur</th>
              <th>Bénéficiaire</th>
              <th>Initié par</th>
              <th>Statut</th>
              <th class="num">Montant</th>
            </tr>
          </thead>
          <tbody>
            @for (r of rows(); track r.transaction.id) {
              <tr>
                <td class="nowrap">{{ r.transaction.createdAt | date: 'dd/MM/yyyy HH:mm' }}</td>
                <td class="mono small">{{ r.transaction.reference }}</td>
                <td><span class="badge" [class]="r.transaction.txType">{{ labels[r.transaction.txType] }}</span></td>
                <td>
                  @if (r.source; as p) {
                    <a class="party" [routerLink]="['/admin/users', p.ownerId]">{{ p.ownerName }}</a>
                    <span class="muted small">{{ p.walletName }} · n° {{ p.walletId }}</span>
                  } @else {
                    <span class="muted small">Source externe (simulée)</span>
                  }
                </td>
                <td>
                  @if (r.target; as p) {
                    <a class="party" [routerLink]="['/admin/users', p.ownerId]">{{ p.ownerName }}</a>
                    <span class="muted small">{{ p.walletName }} · n° {{ p.walletId }}</span>
                  } @else {
                    <span class="muted small">Sortie externe (simulée)</span>
                  }
                </td>
                <td class="small">
                  <a [routerLink]="['/admin/users', r.initiator.id]">{{ r.initiator.fullName }}</a>
                  <span class="muted">{{ r.initiator.email }}</span>
                </td>
                <td>
                  <span class="badge" [class]="r.transaction.status">{{ r.transaction.status === 'SUCCESS' ? 'Réussie' : 'Échouée' }}</span>
                  @if (r.transaction.failureReason) {
                    <span class="small amount-out reason">{{ r.transaction.failureReason }}</span>
                  }
                </td>
                <td class="num" [class.muted]="r.transaction.status === 'FAILED'">
                  <strong>{{ r.transaction.amount | number: '1.2-2' }} {{ r.transaction.currency }}</strong>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    }
  `,
  styles: `
    td span.small, td span.muted { display: block; }
    .party { font-weight: 700; color: #172033; text-decoration: none; }
    .party:hover { color: #173a63; text-decoration: underline; }
    td.small a { display: block; font-weight: 600; text-decoration: none; }
    .reason { margin-top: 4px; max-width: 220px; }
    .nowrap { white-space: nowrap; }
    .empty { margin: 0; padding: 6px 0; }
  `,
})
export class AdminTxTableComponent {
  rows = input.required<AdminTransaction[]>();
  labels = TX_TYPE_LABELS;
}
