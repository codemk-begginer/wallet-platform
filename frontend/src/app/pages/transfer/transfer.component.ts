import { DecimalPipe } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';
import { Wallet, WalletTransaction } from '../../core/models';

@Component({
  selector: 'app-transfer',
  imports: [DecimalPipe, FormsModule],
  template: `
    <h1>Transfert entre utilisateurs</h1>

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
      @if (result(); as tx) {
        <div class="alert ok">
          Transfert de {{ tx.amount | number: '1.2-2' }} {{ tx.currency }} effectué.
          Référence : <strong class="mono">{{ tx.reference }}</strong>
        </div>
      }

      <button class="btn" type="submit" [disabled]="busy() || !sourceId || !amount">Envoyer</button>
    </form>
  `,
  styles: `
    .form { display: flex; flex-direction: column; gap: 14px; max-width: 720px; }
    .radio { flex-direction: row; align-items: center; gap: 6px; }
    .radio input { min-width: 0; }
  `,
})
export class TransferComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);

  wallets = signal<Wallet[]>([]);
  activeWallets = computed(() => this.wallets().filter((w) => w.status === 'ACTIVE'));
  error = signal<string | null>(null);
  result = signal<WalletTransaction | null>(null);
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
    this.busy.set(true);
    this.error.set(null);
    this.result.set(null);
    this.api
      .transfer({
        sourceWalletId: this.sourceId,
        targetWalletId: this.mode !== 'email' && this.targetId ? Number(this.targetId) : undefined,
        recipientEmail: this.mode === 'email' ? this.recipientEmail : undefined,
        amount: Number(this.amount),
        description: this.description || undefined,
      })
      .subscribe({
        next: (tx) => {
          this.result.set(tx);
          this.amount = null;
          this.description = '';
          this.busy.set(false);
          this.load();
        },
        error: (e) => {
          this.error.set(errorMessage(e));
          this.busy.set(false);
        },
      });
  }
}
