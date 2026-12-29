import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';
import { Wallet } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { showTxFailure, showTxSuccess } from '../../core/tx-result';

@Component({
  selector: 'app-transfer',
  imports: [DecimalPipe, FormsModule],
  template: `
    <h1>Transfert entre utilisateurs</h1>

    <div class="transfer-layout">
    <form class="card form" (ngSubmit)="submit()">
      <label>
        Portefeuille source
        <select name="source" [(ngModel)]="sourceId" (ngModelChange)="sourceChanged()">
          @for (w of activeWallets(); track w.id) {
            <option [ngValue]="w.id">{{ w.name }} — {{ w.balance | number: '1.2-2' }} {{ w.currency }}</option>
          }
        </select>
      </label>

      <div class="row">
        <label class="radio"><input type="radio" name="mode" value="email" [(ngModel)]="mode" /> Vers un autre utilisateur (email)</label>
        <label class="radio"><input type="radio" name="mode" value="own" [(ngModel)]="mode" /> Vers un de mes portefeuilles</label>
        <label class="radio"><input type="radio" name="mode" value="id" [(ngModel)]="mode" /> Par numéro de portefeuille</label>
      </div>

      @switch (mode) {
        @case ('email') {
          <label>
            Email du bénéficiaire
            <input type="email" name="email" [(ngModel)]="recipientEmail" placeholder="beneficiaire@exemple.com" />
            <span class="small muted">Le montant sera crédité sur son premier portefeuille actif en {{ source()?.currency }}.</span>
          </label>
        }
        @case ('own') {
          <label>
            Portefeuille destinataire
            <select name="own" [(ngModel)]="targetId">
              @for (w of ownTargets(); track w.id) {
                <option [ngValue]="w.id">{{ w.name }} ({{ w.currency }})</option>
              } @empty {
                <option disabled>Aucun autre portefeuille dans cette devise</option>
              }
            </select>
          </label>
        }
        @case ('id') {
          <label>Numéro du portefeuille destinataire <input type="number" name="targetId" [(ngModel)]="targetId" min="1" /></label>
        }
      }

      <div class="row">
        <label>Montant ({{ source()?.currency }}) <input type="number" name="amount" [(ngModel)]="amount" min="0.01" step="0.01" /></label>
        <label style="flex: 1">Motif (facultatif) <input name="description" [(ngModel)]="description" maxlength="255" /></label>
      </div>

      @if (source(); as s) {
        <p class="small muted">
          Plafond par opération : {{ s.perTransactionLimit | number: '1.2-2' }} {{ s.currency }} ·
          plafond journalier : {{ s.dailyLimit | number: '1.2-2' }} {{ s.currency }}
        </p>
      }

      @if (error()) { <div class="alert error">{{ error() }}</div> }

      <button class="btn" type="submit" [disabled]="busy() || !sourceId || !amount">{{ busy() ? 'Envoi…' : 'Envoyer' }}</button>
    </form>

    <aside class="card side">
      <img src="/images/transfer.jpg" alt="Deux téléphones échangeant un paiement" />
      <div class="side-body">
        <h2>Avant d'envoyer</h2>
        <ul>
          <li>Le bénéficiaire doit avoir un portefeuille <strong>actif</strong> dans la même devise.</li>
          <li>Chaque transfert reçoit une <strong>référence unique</strong>, visible des deux côtés.</li>
          <li>Une tentative refusée est tout de même <strong>tracée</strong> dans votre historique.</li>
        </ul>
      </div>
    </aside>
    </div>
  `,
  styles: `
    .transfer-layout { display: grid; grid-template-columns: minmax(0, 720px) minmax(260px, 340px); gap: 18px; align-items: start; }
    .form { display: flex; flex-direction: column; gap: 14px; margin-bottom: 0; }
    .side { padding: 0; overflow: hidden; }
    .side img { display: block; width: 100%; aspect-ratio: 4 / 3; object-fit: cover; }
    .side-body { padding: 16px 18px 6px; }
    .side ul { margin: 0; padding-left: 18px; color: #475569; line-height: 1.55; display: flex; flex-direction: column; gap: 8px; }
    @media (max-width: 1000px) { .transfer-layout { grid-template-columns: 1fr; } .side { display: none; } }
    .radio { flex-direction: row; align-items: center; gap: 6px; }
    .radio input { min-width: 0; }
  `,
})
export class TransferComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);

  wallets = signal<Wallet[]>([]);
  activeWallets = computed(() => this.wallets().filter((w) => w.status === 'ACTIVE'));
  private notify = inject(NotifyService);
  error = signal<string | null>(null);
  busy = signal(false);

  sourceId: number | null = null;
  mode: 'email' | 'own' | 'id' = 'email';
  recipientEmail = '';
  targetId: number | null = null;
  amount: number | null = null;
  description = '';

  private sourceSignal = signal<number | null>(null);
  source = computed(() => this.wallets().find((w) => w.id === this.sourceSignal()) ?? null);
  ownTargets = computed(() =>
    this.activeWallets().filter((w) => w.id !== this.sourceSignal() && w.currency === this.source()?.currency),
  );

  ngOnInit(): void {
    const src = Number(this.route.snapshot.queryParamMap.get('source'));
    if (Number.isFinite(src) && src > 0) this.sourceId = src;
    this.load();
  }

  load(): void {
    this.api.wallets().subscribe({
      next: (ws) => {
        this.wallets.set(ws);
        if (this.sourceId === null) this.sourceId = this.activeWallets()[0]?.id ?? null;
        this.sourceChanged();
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  sourceChanged(): void {
    this.sourceSignal.set(this.sourceId);
  }

  submit(): void {
    if (this.sourceId === null) return;
    const source = this.source();
    const amount = Number(this.amount);
    const recipient =
      this.mode === 'email'
        ? this.recipientEmail.trim()
        : this.mode === 'own'
          ? (this.wallets().find((w) => w.id === Number(this.targetId))?.name ?? `Portefeuille n° ${this.targetId}`)
          : `Portefeuille n° ${this.targetId}`;
    this.busy.set(true);
    this.error.set(null);
    this.api
      .transfer({
        sourceWalletId: this.sourceId,
        targetWalletId: this.mode !== 'email' && this.targetId ? Number(this.targetId) : undefined,
        recipientEmail: this.mode === 'email' ? this.recipientEmail : undefined,
        amount,
        description: this.description || undefined,
      })
      .subscribe({
        next: (tx) => {
          showTxSuccess(this.notify, tx, [
            ...(source ? [{ label: 'Depuis', value: source.name }] : []),
            { label: 'Vers', value: recipient },
          ]);
          this.amount = null;
          this.description = '';
          this.busy.set(false);
          this.load();
        },
        error: (e) => {
          this.error.set(errorMessage(e));
          showTxFailure(this.notify, 'TRANSFER', amount, source?.currency, e);
          this.busy.set(false);
        },
      });
  }
}
