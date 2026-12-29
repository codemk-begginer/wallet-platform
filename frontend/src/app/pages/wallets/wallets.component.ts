import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, HostListener, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService, errorMessage } from '../../core/api.service';
import { Wallet } from '../../core/models';
import { NotifyService, formatAmount } from '../../core/notify.service';
import { showTxFailure, showTxSuccess } from '../../core/tx-result';

@Component({
  selector: 'app-wallets',
  imports: [DecimalPipe, FormsModule, RouterLink],
  template: `
    <div class="page-header">
      <div>
        <h1>Mes portefeuilles</h1>
        <p class="subtitle muted small">{{ wallets().length }} / 5 portefeuille(s) configuré(s)</p>
      </div>
      <div class="header-actions">
        <button
          class="btn ghost"
          type="button"
          (click)="openOpDialog('deposit')"
          [disabled]="activeWallets().length === 0"
          [title]="activeWallets().length === 0 ? 'Créez ou activez d’abord un portefeuille' : 'Effectuer un dépôt simulé'">
          + Faire un dépôt
        </button>
        <button
          class="btn"
          type="button"
          (click)="openCreateDialog()"
          [disabled]="wallets().length >= 5"
          [title]="wallets().length >= 5 ? 'Limite de 5 portefeuilles atteinte' : 'Créer un nouveau portefeuille'">
          + Nouveau portefeuille
        </button>
      </div>
    </div>

    @if (error()) { <div class="alert error">{{ error() }}</div> }

    <div class="card data-card">
      <div class="table-toolbar">
        <div class="search-box">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            placeholder="Rechercher par nom ou numéro…"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)" />
        </div>

        <div class="toolbar-filters">
          <select [ngModel]="currencyFilter()" (ngModelChange)="currencyFilter.set($event)" aria-label="Filtrer par devise">
            <option value="">Toutes devises</option>
            <option value="XAF">XAF</option>
            <option value="EUR">EUR</option>
            <option value="USD">USD</option>
          </select>

          <select [ngModel]="statusFilter()" (ngModelChange)="statusFilter.set($event)" aria-label="Filtrer par statut">
            <option value="">Tous statuts</option>
            <option value="ACTIVE">Actif</option>
            <option value="BLOCKED">Bloqué</option>
          </select>
        </div>
      </div>

      @if (wallets().length === 0) {
        <div class="empty">
          <img class="empty-img" src="/images/empty-wallet.jpg" alt="Portefeuille vide" />
          <strong>Aucun portefeuille pour l'instant</strong>
          <p class="muted">Créez votre premier portefeuille pour commencer à simuler dépôts, retraits et transferts.</p>
          <button class="btn" type="button" (click)="openCreateDialog()">Créer mon premier portefeuille</button>
        </div>
      } @else if (filteredWallets().length === 0) {
        <div class="empty">
          <p class="muted">Aucun portefeuille ne correspond à vos filtres.</p>
          <button class="btn ghost" type="button" (click)="resetFilters()">Réinitialiser les filtres</button>
        </div>
      } @else {
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Portefeuille</th>
                <th>Devise</th>
                <th class="num">Plafond / op.</th>
                <th class="num">Plafond jour</th>
                <th>Statut</th>
                <th class="num">Solde</th>
                <th class="action-col">Action</th>
              </tr>
            </thead>
            <tbody>
              @for (w of filteredWallets(); track w.id; let i = $index; let count = $count) {
                <tr class="data-row" [class.menu-active]="openMenuId() === w.id" [routerLink]="['/app/wallets', w.id]">
                  <td>
                    <div class="wallet-cell">
                      <span class="wallet-monogram" aria-hidden="true">{{ monogram(w.name) }}</span>
                      <div class="wallet-info">
                        <strong class="wallet-name">{{ w.name }}</strong>
                        <span class="wallet-id mono muted small">N° {{ w.id }}</span>
                      </div>
                    </div>
                  </td>
                  <td><span class="currency-tag">{{ w.currency }}</span></td>
                  <td class="num muted tabular">{{ w.perTransactionLimit | number: '1.0-2' }} <span class="curr-sub">{{ w.currency }}</span></td>
                  <td class="num muted tabular">{{ w.dailyLimit | number: '1.0-2' }} <span class="curr-sub">{{ w.currency }}</span></td>
                  <td>
                    <span class="status-badge" [class]="w.status">
                      <i class="status-dot" aria-hidden="true"></i>
                      {{ w.status === 'ACTIVE' ? 'Actif' : w.blockedByAdmin ? 'Bloqué par l’admin' : 'Bloqué' }}
                    </span>
                  </td>
                  <td class="num balance-cell tabular">{{ w.balance | number: '1.2-2' }} <span class="curr-sub">{{ w.currency }}</span></td>
                  <td class="action-col" (click)="$event.stopPropagation()">
                    <div class="menu-anchor">
                      <button
                        type="button"
                        class="dots-btn"
                        aria-label="Actions du portefeuille"
                        [attr.aria-expanded]="openMenuId() === w.id"
                        (click)="toggleMenu(w.id, $event)">
                        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <circle cx="12" cy="5" r="2" />
                          <circle cx="12" cy="12" r="2" />
                          <circle cx="12" cy="19" r="2" />
                        </svg>
                      </button>

                      @if (openMenuId() === w.id) {
                        <div class="action-menu" [class.open-up]="count >= 3 && i >= count - 2" role="menu">
                          @if (w.status === 'ACTIVE') {
                            <button type="button" class="menu-item" role="menuitem" (click)="openOpDialog('deposit', w)">
                              Faire un dépôt
                            </button>
                            <button type="button" class="menu-item" role="menuitem" (click)="openOpDialog('withdraw', w)">
                              Faire un retrait
                            </button>
                            <button type="button" class="menu-item" role="menuitem" (click)="goTransfer(w)">
                              Faire un transfert
                            </button>
                            <div class="menu-sep"></div>
                          }
                          <a class="menu-item" role="menuitem" [routerLink]="['/app/wallets', w.id]" (click)="openMenuId.set(null)">
                            Gérer le portefeuille
                          </a>
                          <div class="menu-sep"></div>
                          <button
                            type="button"
                            class="menu-item"
                            [class.danger]="w.status === 'ACTIVE'"
                            [class.success]="w.status !== 'ACTIVE'"
                            role="menuitem"
                            [disabled]="busyId() === w.id || w.blockedByAdmin"
                            [title]="w.blockedByAdmin ? 'Seul un administrateur peut débloquer ce portefeuille' : ''"
                            (click)="toggleStatus(w)">
                            {{ w.status === 'ACTIVE' ? 'Bloquer' : w.blockedByAdmin ? 'Bloqué par l’admin' : 'Débloquer' }}
                          </button>
                        </div>
                      }
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <div class="table-footer">
          <span class="small muted">
            {{ filteredWallets().length }} portefeuille(s) affiché(s) sur {{ wallets().length }}
          </span>
        </div>
      }
    </div>

    @if (createDialogOpen()) {
      <div class="modal-backdrop" (click)="closeCreateDialog()">
        <form
          class="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-wallet-title"
          (click)="$event.stopPropagation()"
          (ngSubmit)="create()">
          <div class="modal-header">
            <h2 id="create-wallet-title">Nouveau portefeuille</h2>
            <button
              class="modal-close"
              type="button"
              aria-label="Fermer"
              [disabled]="creating()"
              (click)="closeCreateDialog()">
              ×
            </button>
          </div>

          <div class="modal-body form-body">
            @if (createError()) {
              <div class="alert error" style="margin: 0">{{ createError() }}</div>
            }

            <label>
              Nom du portefeuille
              <input
                #nameInput
                name="name"
                [(ngModel)]="name"
                placeholder="Ex. : Épargne, Dépenses courantes"
                required
                maxlength="100"
                autocomplete="off" />
            </label>

            <div class="field-group">
              <span class="field-label">Devise</span>
              <div class="currency-choices" role="radiogroup" aria-label="Devise du portefeuille">
                @for (c of currencies; track c.code) {
                  <button
                    type="button"
                    class="currency-option"
                    [class.selected]="currency === c.code"
                    (click)="currency = c.code">
                    <strong>{{ c.code }}</strong>
                    <span>{{ c.label }}</span>
                  </button>
                }
              </div>
            </div>
          </div>

          <div class="modal-actions">
            <button class="btn ghost" type="button" [disabled]="creating()" (click)="closeCreateDialog()">Annuler</button>
            <button class="btn" type="submit" [disabled]="!name.trim() || creating()">
              {{ creating() ? 'Création…' : 'Créer le portefeuille' }}
            </button>
          </div>
        </form>
      </div>
    }

    @if (opDialogOpen()) {
      <div class="modal-backdrop" (click)="closeOpDialog()">
        <form
          class="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="op-wallet-title"
          (click)="$event.stopPropagation()"
          (ngSubmit)="submitOperation()">
          <div class="modal-header">
            <h2 id="op-wallet-title">{{ opType === 'deposit' ? 'Faire un dépôt' : 'Faire un retrait' }}</h2>
            <button
              class="modal-close"
              type="button"
              aria-label="Fermer"
              [disabled]="opBusy()"
              (click)="closeOpDialog()">
              ×
            </button>
          </div>

          <div class="modal-body form-body">
            <div class="op-tabs" role="tablist" aria-label="Type d'opération">
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="opType === 'deposit'"
                [class.active]="opType === 'deposit'"
                (click)="setOpType('deposit')">
                Dépôt
              </button>
              <button
                type="button"
                role="tab"
                [attr.aria-selected]="opType === 'withdraw'"
                [class.active]="opType === 'withdraw'"
                (click)="setOpType('withdraw')">
                Retrait
              </button>
            </div>

            @if (opError()) {
              <div class="alert error" style="margin: 0">{{ opError() }}</div>
            }

            <label>
              Portefeuille
              <select name="opWalletId" [(ngModel)]="opWalletId" required>
                @for (w of activeWallets(); track w.id) {
                  <option [ngValue]="w.id">{{ w.name }} — {{ w.balance | number: '1.2-2' }} {{ w.currency }}</option>
                }
              </select>
            </label>

            <label>
              Montant @if (selectedOpWallet(); as w) { ({{ w.currency }}) }
              <input
                #opAmountInput
                type="number"
                name="opAmount"
                [(ngModel)]="opAmount"
                min="0.01"
                step="0.01"
                placeholder="Ex. : 10000"
                required />
            </label>

            @if (selectedOpWallet(); as w) {
              <p class="op-hint small muted">
                @if (opType === 'deposit') {
                  Simulation : dépôt maximum autorisé de <strong>100 000,00 {{ w.currency }}</strong> par opération.
                } @else {
                  Solde disponible : <strong>{{ w.balance | number: '1.2-2' }} {{ w.currency }}</strong> ·
                  Plafond / op. : <strong>{{ w.perTransactionLimit | number: '1.0-2' }} {{ w.currency }}</strong>
                }
              </p>
            }

            <label>
              Description (facultatif)
              <input name="opDescription" [(ngModel)]="opDescription" maxlength="255" placeholder="Ex. : Alimentation du compte" />
            </label>
          </div>

          <div class="modal-actions">
            <button class="btn ghost" type="button" [disabled]="opBusy()" (click)="closeOpDialog()">Annuler</button>
            <button class="btn" type="submit" [disabled]="!opWalletId || !opAmount || opAmount <= 0 || opBusy()">
              {{ opBusy() ? 'Validation…' : (opType === 'deposit' ? 'Valider le dépôt' : 'Valider le retrait') }}
            </button>
          </div>
        </form>
      </div>
    }
  `,
  styles: `
    .header-actions { display: flex; gap: 10px; flex-wrap: wrap; }
    .subtitle { margin: 4px 0 0; }
    .tabular { font-variant-numeric: tabular-nums; }
    .search-box { display: flex; align-items: center; gap: 8px; flex: 1; min-width: 220px; max-width: 340px; padding: 0 10px; background: #fff; border: 1px solid #cbd5e1; border-radius: 3px; }
    .search-box:focus-within { border-color: #173a63; outline: 2px solid #b8c9db; }
    .search-box svg { width: 15px; height: 15px; color: #64748b; flex-shrink: 0; }
    .search-box input { border: 0; padding: 7px 0; min-width: 0; width: 100%; background: none; outline: 0; }
    .toolbar-filters { display: flex; gap: 8px; flex-wrap: wrap; }
    .toolbar-filters select { min-width: 138px; padding: 7px 10px; border-color: #cbd5e1; }
    .table-wrap { overflow: visible; }
    .data-table thead th { background: #f4f6f9; color: #475569; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .05em; padding: 11px 16px; border-bottom: 1px solid #dfe5ec; white-space: nowrap; }
    .data-table tbody td { padding: 13px 16px; border-bottom: 1px solid #edf1f5; vertical-align: middle; }
    .data-table tbody tr:last-child td { border-bottom: 0; }
    .data-row { cursor: pointer; }
    .data-row:hover td, .data-row.menu-active td { background: #f8fafc; }
    .wallet-cell { display: flex; align-items: center; gap: 11px; }
    .wallet-monogram { width: 34px; height: 34px; border-radius: 3px; background: #eef2f6; border: 1px solid #d7dee8; color: #173a63; display: grid; place-items: center; font: 800 12px/1 inherit; flex-shrink: 0; }
    .wallet-info { display: flex; flex-direction: column; }
    .wallet-name { color: #172033; font-weight: 700; line-height: 1.25; }
    .currency-tag { padding: 3px 8px; border: 1px solid #d7dee8; border-radius: 3px; background: #f8fafc; color: #334155; font: 700 11.5px/1 inherit; }
    .curr-sub { font: 600 11px/1 inherit; color: #64748b; }
    .balance-cell { font-size: 14.5px; font-weight: 700; color: #172033; }
    .status-badge { display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; font: 600 12px/1.2 inherit; white-space: nowrap; }
    .status-dot { width: 6px; height: 6px; border-radius: 50%; }
    .status-badge.ACTIVE { background: #dcfce7; color: #166534; }
    .status-badge.ACTIVE .status-dot { background: #16a34a; }
    .status-badge.BLOCKED { background: #fee2e2; color: #991b1b; }
    .status-badge.BLOCKED .status-dot { background: #dc2626; }
    .empty { display: flex; flex-direction: column; align-items: center; gap: 12px; padding: 38px 16px; text-align: center; }
    .empty p { margin: 0; max-width: 420px; }
    .empty-img { width: 220px; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 4px; border: 1px solid #dfe5ec; }
    .form-body { display: flex; flex-direction: column; gap: 14px; }
    .form-body input, .form-body select { width: 100%; }
    .field-group { display: flex; flex-direction: column; gap: 6px; }
    .field-label { font-size: 13px; color: #334155; }
    .currency-choices { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .currency-option { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 3px; background: #fff; font: inherit; cursor: pointer; }
    .currency-option strong { color: #172033; }
    .currency-option span { font-size: 11px; color: #64748b; }
    .currency-option:hover { border-color: #94a3b8; background: #f8fafc; }
    .currency-option.selected { border-color: #173a63; background: #f0f4f9; box-shadow: inset 0 0 0 1px #173a63; }
    .op-tabs { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 4px; background: #f1f5f9; border-radius: 3px; }
    .op-tabs button { border: 0; background: none; padding: 7px 12px; border-radius: 3px; font: 600 13px/1.2 inherit; color: #475569; cursor: pointer; }
    .op-tabs button.active { background: #fff; color: #172033; box-shadow: 0 1px 2px rgba(23,32,51,.1); }
    .op-hint { padding: 8px 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 3px; }
    @media (max-width: 820px) { .table-wrap { overflow-x: auto; } .search-box { max-width: none; } }
  `,
})
export class WalletsComponent implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);
  private notify = inject(NotifyService);
  private nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');
  private opAmountInput = viewChild<ElementRef<HTMLInputElement>>('opAmountInput');

  readonly currencies = [
    { code: 'XAF', label: 'FCFA (CEMAC)' },
    { code: 'EUR', label: 'Euro' },
    { code: 'USD', label: 'Dollar US' },
  ];

  wallets = signal<Wallet[]>([]);
  activeWallets = computed(() => this.wallets().filter((w) => w.status === 'ACTIVE'));
  error = signal<string | null>(null);
  createError = signal<string | null>(null);
  createDialogOpen = signal(false);
  creating = signal(false);
  opDialogOpen = signal(false);
  opBusy = signal(false);
  opError = signal<string | null>(null);
  openMenuId = signal<number | null>(null);
  busyId = signal<number | null>(null);

  search = signal('');
  currencyFilter = signal('');
  statusFilter = signal('');

  name = '';
  currency = 'XAF';

  opType: 'deposit' | 'withdraw' = 'deposit';
  opWalletId: number | null = null;
  opAmount: number | null = null;
  opDescription = '';

  selectedOpWallet(): Wallet | null {
    return this.activeWallets().find((w) => w.id === this.opWalletId) ?? null;
  }

  filteredWallets = computed(() => {
    const q = this.search().trim().toLowerCase();
    const cur = this.currencyFilter();
    const st = this.statusFilter();
    return this.wallets().filter((w) => {
      if (cur && w.currency !== cur) return false;
      if (st && w.status !== st) return false;
      if (q && !w.name.toLowerCase().includes(q) && !String(w.id).includes(q)) return false;
      return true;
    });
  });

  ngOnInit(): void {
    this.load();
  }

  monogram(name: string): string {
    const clean = name.trim();
    if (!clean) return 'W';
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }

  resetFilters(): void {
    this.search.set('');
    this.currencyFilter.set('');
    this.statusFilter.set('');
  }

  toggleMenu(id: number, event: Event): void {
    event.stopPropagation();
    this.openMenuId.set(this.openMenuId() === id ? null : id);
  }

  goTransfer(w: Wallet): void {
    this.openMenuId.set(null);
    this.router.navigate(['/app/transfer'], { queryParams: { source: w.id } });
  }

  toggleStatus(w: Wallet): void {
    const next = w.status === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE';
    this.openMenuId.set(null);
    this.busyId.set(w.id);
    this.api.updateStatus(w.id, next).subscribe({
      next: () => {
        this.busyId.set(null);
        this.notify.success(
          next === 'BLOCKED' ? 'Portefeuille bloqué' : 'Portefeuille débloqué',
          next === 'BLOCKED' ? `« ${w.name} » n'accepte plus aucune opération.` : `« ${w.name} » est de nouveau utilisable.`,
        );
        this.load();
      },
      error: (e) => {
        this.busyId.set(null);
        this.notify.error('Changement de statut impossible', errorMessage(e));
      },
    });
  }

  openOpDialog(type: 'deposit' | 'withdraw', wallet?: Wallet): void {
    const target = wallet ?? this.activeWallets()[0];
    if (!target) return;
    this.openMenuId.set(null);
    this.opType = type;
    this.opWalletId = target.id;
    this.opAmount = null;
    this.opDescription = '';
    this.opError.set(null);
    this.opDialogOpen.set(true);
    setTimeout(() => this.opAmountInput()?.nativeElement.focus());
  }

  setOpType(type: 'deposit' | 'withdraw'): void {
    this.opType = type;
    this.opError.set(null);
  }

  closeOpDialog(): void {
    if (this.opBusy()) return;
    this.opDialogOpen.set(false);
    this.opError.set(null);
  }

  submitOperation(): void {
    if (!this.opWalletId || !this.opAmount || this.opAmount <= 0) return;
    const walletId = Number(this.opWalletId);
    const amount = Number(this.opAmount);
    const desc = this.opDescription.trim() || undefined;
    const call =
      this.opType === 'deposit'
        ? this.api.deposit(walletId, amount, desc)
        : this.api.withdraw(walletId, amount, desc);

    const wallet = this.selectedOpWallet();
    const txType = this.opType === 'deposit' ? 'DEPOSIT' : 'WITHDRAWAL';

    this.opBusy.set(true);
    this.opError.set(null);
    call.subscribe({
      next: (tx) => {
        this.opBusy.set(false);
        this.opDialogOpen.set(false);
        const newBalance = wallet ? wallet.balance + (txType === 'DEPOSIT' ? tx.amount : -tx.amount) : null;
        showTxSuccess(this.notify, tx, [
          ...(wallet ? [{ label: 'Portefeuille', value: wallet.name }] : []),
          ...(newBalance !== null ? [{ label: 'Nouveau solde', value: formatAmount(newBalance, tx.currency) }] : []),
        ]);
        this.load();
      },
      error: (e) => {
        this.opBusy.set(false);
        this.opError.set(errorMessage(e));
        showTxFailure(this.notify, txType, amount, wallet?.currency, e);
        this.load();
      },
    });
  }

  openCreateDialog(): void {
    if (this.wallets().length >= 5) return;
    this.openMenuId.set(null);
    this.createError.set(null);
    this.createDialogOpen.set(true);
    setTimeout(() => this.nameInput()?.nativeElement.focus());
  }

  closeCreateDialog(): void {
    if (this.creating()) return;
    this.createDialogOpen.set(false);
    this.createError.set(null);
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.openMenuId() !== null) this.openMenuId.set(null);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.openMenuId() !== null) this.openMenuId.set(null);
    if (this.createDialogOpen()) this.closeCreateDialog();
    if (this.opDialogOpen()) this.closeOpDialog();
  }

  load(): void {
    this.api.wallets().subscribe({
      next: (ws) => this.wallets.set(ws),
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  create(): void {
    const trimmed = this.name.trim();
    if (!trimmed) return;
    this.creating.set(true);
    this.createError.set(null);
    this.api.createWallet(trimmed, this.currency).subscribe({
      next: (w) => {
        this.name = '';
        this.currency = 'XAF';
        this.creating.set(false);
        this.createDialogOpen.set(false);
        this.notify.success('Portefeuille créé', `« ${w.name} » (${w.currency}) est prêt à être utilisé.`);
        this.load();
      },
      error: (e) => {
        this.createError.set(errorMessage(e));
        this.notify.error('Création impossible', errorMessage(e));
        this.creating.set(false);
      },
    });
  }
}
