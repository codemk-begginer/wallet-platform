import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/admin-api.service';
import { errorMessage } from '../../core/api.service';
import { AdminUserDetail, KYC_LABELS, Wallet } from '../../core/models';
import { NotifyService } from '../../core/notify.service';
import { AdminTxTableComponent } from '../../shared/admin-tx-table.component';

type DocKind = 'front' | 'back' | 'selfie';

const ID_TYPE_LABELS: Record<string, string> = {
  CNI: "Carte nationale d'identité",
  PASSPORT: 'Passeport',
  RESIDENCE_CARD: 'Carte de séjour',
  DRIVER_LICENSE: 'Permis de conduire',
};

const DOC_LABELS: Record<DocKind, string> = { front: 'Pièce — recto', back: 'Pièce — verso', selfie: 'Selfie' };

@Component({
  selector: 'app-admin-user-detail',
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, AdminTxTableComponent],
  template: `
    <a class="back" routerLink="/admin/users">← Utilisateurs &amp; KYC</a>

    @if (error()) { <div class="alert error">{{ error() }}</div> }

    @if (detail(); as d) {
      <div class="page-header">
        <div>
          <p class="eyebrow">Fiche utilisateur n° {{ d.user.id }}</p>
          <h1>{{ d.user.fullName }}</h1>
        </div>
        <div class="header-badges">
          <span class="badge" [class]="d.user.role ?? 'USER'">{{ d.user.role === 'ADMIN' ? 'Administrateur' : 'Utilisateur' }}</span>
          @if (d.user.kycStatus; as k) { <span class="badge" [class]="k">KYC {{ kycLabels[k].toLowerCase() }}</span> }
        </div>
      </div>

      <div class="two-cols">
        <div class="card">
          <h2>Identité &amp; coordonnées</h2>
          <dl class="facts">
            <dt>Email</dt><dd>{{ d.user.email }}</dd>
            <dt>Téléphone</dt><dd>{{ d.user.phone || '—' }}</dd>
            <dt>Naissance</dt><dd>{{ d.user.birthDate ? (d.user.birthDate | date: 'dd/MM/yyyy') : '—' }}{{ d.user.birthPlace ? ' à ' + d.user.birthPlace : '' }}</dd>
            <dt>Nationalité</dt><dd>{{ d.user.nationality || '—' }}</dd>
            <dt>Résidence</dt><dd>{{ residence() }}</dd>
            <dt>Profession</dt><dd>{{ d.user.profession || '—' }}</dd>
            <dt>Origine des fonds</dt><dd>{{ d.user.fundsSource || '—' }}</dd>
            <dt>Inscrit le</dt><dd>{{ d.user.createdAt | date: 'dd/MM/yyyy HH:mm' }}</dd>
          </dl>
        </div>

        <div class="card kyc-card">
          <div class="section-heading">
            <div>
              <p class="eyebrow">Vérification</p>
              <h2>Dossier KYC</h2>
            </div>
            @if (d.user.kycStatus; as k) { <span class="badge" [class]="k">{{ kycLabels[k] }}</span> }
          </div>

          @if (d.user.idType) {
            <dl class="facts">
              <dt>Pièce</dt><dd>{{ idLabel(d.user.idType) }}</dd>
              <dt>Numéro</dt><dd class="mono">{{ d.user.idNumberMasked || '—' }}</dd>
              <dt>Validité</dt>
              <dd>{{ d.user.idIssueDate ? (d.user.idIssueDate | date: 'dd/MM/yyyy') : '?' }} → {{ d.user.idExpiryDate ? (d.user.idExpiryDate | date: 'dd/MM/yyyy') : '?' }}</dd>
            </dl>
          } @else {
            <p class="muted">Compte créé sans dossier d'identité.</p>
          }

          @if (d.user.kycReviewedAt) {
            <p class="small muted review">Décision rendue le {{ d.user.kycReviewedAt | date: 'dd/MM/yyyy HH:mm' }}.</p>
          }
          @if (d.user.kycStatus === 'REJECTED' && d.user.kycRejectionReason) {
            <div class="alert error">Motif du refus : {{ d.user.kycRejectionReason }}</div>
          }

          @if (docKinds().length > 0) {
            <div class="docs">
              @for (k of docKinds(); track k) {
                <button type="button" class="doc" (click)="preview.set(k)" [disabled]="!docs()[k]">
                  @if (docs()[k]; as url) {
                    <img [src]="url" [alt]="docLabels[k]" />
                  } @else {
                    <span class="doc-ph small muted">{{ docErrors()[k] ? 'Indisponible' : 'Chargement…' }}</span>
                  }
                  <span class="small">{{ docLabels[k] }}</span>
                </button>
              }
            </div>
          }

          @if (d.user.role !== 'ADMIN') {
            <div class="kyc-actions">
              <button class="btn success" (click)="approve()" [disabled]="busy() || d.user.kycStatus === 'VERIFIED'">Valider le dossier</button>
              <button class="btn danger" (click)="openReject()" [disabled]="busy() || d.user.kycStatus === 'REJECTED'">Refuser…</button>
            </div>
          }
        </div>
      </div>

      <div class="card">
        <div class="section-heading">
          <div>
            <p class="eyebrow">Comptes</p>
            <h2>Portefeuilles ({{ d.wallets.length }})</h2>
          </div>
        </div>
        @if (d.wallets.length === 0) {
          <p class="muted">Aucun portefeuille.</p>
        } @else {
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Portefeuille</th>
                  <th>Statut</th>
                  <th class="num">Plafond / op.</th>
                  <th class="num">Plafond jour</th>
                  <th class="num">Solde</th>
                  <th class="num">Action</th>
                </tr>
              </thead>
              <tbody>
                @for (w of d.wallets; track w.id) {
                  <tr>
                    <td><strong>{{ w.name }}</strong><span class="muted small mono wallet-num">n° {{ w.id }} · {{ w.currency }}</span></td>
                    <td>
                      <span class="badge" [class]="w.status">{{ w.status === 'ACTIVE' ? 'Actif' : 'Bloqué' }}</span>
                      @if (w.blockedByAdmin) { <span class="small muted by-admin">par l'admin</span> }
                    </td>
                    <td class="num muted">{{ w.perTransactionLimit | number: '1.0-2' }}</td>
                    <td class="num muted">{{ w.dailyLimit | number: '1.0-2' }}</td>
                    <td class="num"><strong>{{ w.balance | number: '1.2-2' }} {{ w.currency }}</strong></td>
                    <td class="num">
                      @if (w.status === 'ACTIVE') {
                        <button class="btn ghost danger-text" (click)="confirmWallet.set(w)" [disabled]="busy()">Bloquer</button>
                      } @else {
                        <button class="btn ghost" (click)="confirmWallet.set(w)" [disabled]="busy()">Débloquer</button>
                      }
                    </td>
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
            <p class="eyebrow">Historique</p>
            <h2>Dernières opérations</h2>
          </div>
          <a routerLink="/admin/transactions" [queryParams]="{ userId: d.user.id }">Toutes ses transactions →</a>
        </div>
        <app-admin-tx-table [rows]="d.recentTransactions" />
      </div>
    } @else if (!error()) {
      <p class="muted">Chargement…</p>
    }

    @if (rejecting()) {
      <div class="modal-backdrop" (click)="rejecting.set(false)">
        <form class="modal" (click)="$event.stopPropagation()" (ngSubmit)="reject()">
          <div class="modal-header">
            <h2>Refuser le dossier KYC</h2>
            <button type="button" class="modal-close" (click)="rejecting.set(false)" aria-label="Fermer">×</button>
          </div>
          <div class="modal-body">
            <label>Motif communiqué à l'utilisateur
              <textarea name="reason" rows="3" [(ngModel)]="reason" placeholder="Ex. : photo du recto illisible" required></textarea>
            </label>
            <p class="small muted hint">5 caractères minimum.</p>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn ghost" (click)="rejecting.set(false)">Annuler</button>
            <button class="btn danger" type="submit" [disabled]="busy() || reason.trim().length < 5">Confirmer le refus</button>
          </div>
        </form>
      </div>
    }

    @if (confirmWallet(); as w) {
      <div class="modal-backdrop" (click)="confirmWallet.set(null)">
        <div class="modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2>{{ w.status === 'ACTIVE' ? 'Bloquer' : 'Débloquer' }} le portefeuille</h2>
            <button type="button" class="modal-close" (click)="confirmWallet.set(null)" aria-label="Fermer">×</button>
          </div>
          <div class="modal-body">
            @if (w.status === 'ACTIVE') {
              <p>Le portefeuille <strong>{{ w.name }}</strong> ne pourra plus effectuer ni recevoir d'opérations, et son propriétaire ne pourra pas le débloquer lui-même.</p>
            } @else {
              <p>Le portefeuille <strong>{{ w.name }}</strong> pourra de nouveau effectuer des opérations.</p>
            }
          </div>
          <div class="modal-actions">
            <button type="button" class="btn ghost" (click)="confirmWallet.set(null)">Annuler</button>
            <button class="btn" [class.danger]="w.status === 'ACTIVE'" (click)="toggleWallet(w)" [disabled]="busy()">Confirmer</button>
          </div>
        </div>
      </div>
    }

    @if (preview(); as k) {
      <div class="modal-backdrop" (click)="preview.set(null)">
        <div class="modal doc-modal" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2>{{ docLabels[k] }}</h2>
            <button type="button" class="modal-close" (click)="preview.set(null)" aria-label="Fermer">×</button>
          </div>
          <div class="modal-body"><img [src]="docs()[k]" [alt]="docLabels[k]" /></div>
        </div>
      </div>
    }
  `,
  styles: `
    .back { display: inline-block; margin-bottom: 12px; font-size: 13px; font-weight: 700; text-decoration: none; }
    .header-badges { display: flex; gap: 8px; }
    .two-cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 18px; }
    .facts { display: grid; grid-template-columns: 140px 1fr; gap: 8px 12px; margin: 0; }
    .facts dt { color: #64748b; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; }
    .facts dd { margin: 0; }
    .review { margin: 12px 0 0; }
    .docs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 16px; }
    .doc { display: flex; flex-direction: column; gap: 6px; padding: 6px; border: 1px solid #dfe5ec; border-radius: 3px; background: #f8fafc; cursor: zoom-in; font: inherit; color: #334155; }
    .doc:disabled { cursor: default; }
    .doc img, .doc-ph { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 2px; background: #e2e8f0; display: grid; place-items: center; }
    .kyc-actions { display: flex; gap: 10px; margin-top: 18px; padding-top: 14px; border-top: 1px solid #e2e8f0; }
    .by-admin { display: block; margin-top: 3px; }
    .wallet-num { margin-left: 8px; }
    .danger-text { color: #b91c1c; border-color: #f0b4b4; }
    textarea { padding: 8px 10px; border: 1px solid #abb6c5; border-radius: 3px; font: inherit; resize: vertical; }
    .hint { margin-top: 6px !important; }
    .doc-modal { max-width: 760px; }
    .doc-modal img { width: 100%; display: block; border-radius: 3px; }
    @media (max-width: 1000px) { .two-cols { grid-template-columns: 1fr; } }
  `,
})
export class AdminUserDetailComponent implements OnInit, OnDestroy {
  private admin = inject(AdminApiService);
  private notify = inject(NotifyService);
  private route = inject(ActivatedRoute);

  kycLabels = KYC_LABELS;
  docLabels = DOC_LABELS;
  detail = signal<AdminUserDetail | null>(null);
  error = signal<string | null>(null);
  busy = signal(false);
  docs = signal<Partial<Record<DocKind, string>>>({});
  docErrors = signal<Partial<Record<DocKind, boolean>>>({});
  preview = signal<DocKind | null>(null);
  rejecting = signal(false);
  confirmWallet = signal<Wallet | null>(null);
  reason = '';

  private userId = 0;

  docKinds = computed<DocKind[]>(() => {
    const u = this.detail()?.user;
    if (!u) return [];
    return (['front', 'back', 'selfie'] as DocKind[]).filter(
      (k) => (k === 'front' && u.hasIdFront) || (k === 'back' && u.hasIdBack) || (k === 'selfie' && u.hasSelfie),
    );
  });

  residence = computed(() => {
    const u = this.detail()?.user;
    return [u?.address, u?.city, u?.country].filter((v) => !!v).join(', ') || '—';
  });

  ngOnInit(): void {
    this.userId = Number(this.route.snapshot.paramMap.get('id'));
    this.load(true);
  }

  ngOnDestroy(): void {
    Object.values(this.docs()).forEach((url) => url && URL.revokeObjectURL(url));
  }

  idLabel(t: string): string {
    return ID_TYPE_LABELS[t] ?? t;
  }

  approve(): void {
    const user = this.detail()?.user;
    if (!user) return;
    this.busy.set(true);
    this.admin.reviewKyc(this.userId, 'VERIFIED').subscribe({
      next: () => {
        this.busy.set(false);
        this.notify.result({
          kind: 'success',
          title: 'Dossier KYC validé',
          message: `L'identité de ${user.fullName} est désormais vérifiée.`,
          details: [{ label: 'Utilisateur', value: user.email }],
        });
        this.load(false);
      },
      error: (e) => {
        this.busy.set(false);
        this.notify.error('Validation impossible', errorMessage(e));
      },
    });
  }

  openReject(): void {
    this.reason = '';
    this.rejecting.set(true);
  }

  reject(): void {
    const user = this.detail()?.user;
    if (!user) return;
    const reason = this.reason.trim();
    this.busy.set(true);
    this.admin.reviewKyc(this.userId, 'REJECTED', reason).subscribe({
      next: () => {
        this.busy.set(false);
        this.rejecting.set(false);
        this.notify.result({
          kind: 'success',
          title: 'Dossier KYC refusé',
          message: `La décision a été enregistrée et sera visible par ${user.fullName}.`,
          details: [
            { label: 'Utilisateur', value: user.email },
            { label: 'Motif', value: reason },
          ],
        });
        this.load(false);
      },
      error: (e) => {
        this.busy.set(false);
        this.notify.error('Refus impossible', errorMessage(e));
      },
    });
  }

  toggleWallet(w: Wallet): void {
    const next = w.status === 'ACTIVE' ? 'BLOCKED' : 'ACTIVE';
    this.busy.set(true);
    this.admin.updateWalletStatus(w.id, next).subscribe({
      next: (updated) => {
        this.busy.set(false);
        this.confirmWallet.set(null);
        this.detail.update((d) => (d ? { ...d, wallets: d.wallets.map((x) => (x.id === updated.id ? updated : x)) } : d));
        this.notify.success(
          next === 'BLOCKED' ? 'Portefeuille bloqué' : 'Portefeuille débloqué',
          `« ${w.name} » est maintenant ${next === 'BLOCKED' ? 'bloqué par l’administration' : 'actif'}.`,
        );
      },
      error: (e) => {
        this.busy.set(false);
        this.confirmWallet.set(null);
        this.notify.error('Changement de statut impossible', errorMessage(e));
      },
    });
  }

  private load(withDocs: boolean): void {
    this.admin.user(this.userId).subscribe({
      next: (d) => {
        this.detail.set(d);
        if (withDocs) this.docKinds().forEach((k) => this.loadDoc(k));
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }

  private loadDoc(kind: DocKind): void {
    this.admin.kycDocument(this.userId, kind).subscribe({
      next: (blob) => this.docs.update((m) => ({ ...m, [kind]: URL.createObjectURL(blob) })),
      error: () => this.docErrors.update((m) => ({ ...m, [kind]: true })),
    });
  }
}
