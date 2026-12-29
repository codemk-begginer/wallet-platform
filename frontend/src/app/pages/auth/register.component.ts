import { Component, ElementRef, HostListener, OnDestroy, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { NotifyService } from '../../core/notify.service';
import { IdDocType } from '../../core/models';
import { BrandLogoComponent } from '../../shared/brand-logo.component';
import { authStyles } from './auth.styles';

type CaptureSlot = 'front' | 'back' | 'selfie';

interface CapturedDoc {
  blob: Blob;
  previewUrl: string;
  fileName: string;
}

const DOC_TYPE_LABELS: Record<IdDocType, string> = {
  CNI: 'CNI (Carte Nationale d’Identité)',
  PASSPORT: 'Passeport',
  RESIDENCE_CARD: 'Carte de séjour',
  DRIVER_LICENSE: 'Permis de conduire',
};

interface DialCountry {
  code: string;
  dial: string;
  name: string;
}

const DIAL_COUNTRIES: DialCountry[] = [
  { code: 'AF', dial: '+93', name: 'Afghanistan' },
  { code: 'ZA', dial: '+27', name: 'Afrique du Sud' },
  { code: 'DZ', dial: '+213', name: 'Algérie' },
  { code: 'DE', dial: '+49', name: 'Allemagne' },
  { code: 'AO', dial: '+244', name: 'Angola' },
  { code: 'BE', dial: '+32', name: 'Belgique' },
  { code: 'BJ', dial: '+229', name: 'Bénin' },
  { code: 'BR', dial: '+55', name: 'Brésil' },
  { code: 'BF', dial: '+226', name: 'Burkina Faso' },
  { code: 'BI', dial: '+257', name: 'Burundi' },
  { code: 'CM', dial: '+237', name: 'Cameroun' },
  { code: 'CA', dial: '+1', name: 'Canada' },
  { code: 'CF', dial: '+236', name: 'Centrafrique' },
  { code: 'CN', dial: '+86', name: 'Chine' },
  { code: 'CG', dial: '+242', name: 'Congo' },
  { code: 'CI', dial: '+225', name: "Côte d'Ivoire" },
  { code: 'EG', dial: '+20', name: 'Égypte' },
  { code: 'AE', dial: '+971', name: 'Émirats arabes unis' },
  { code: 'ES', dial: '+34', name: 'Espagne' },
  { code: 'US', dial: '+1', name: 'États-Unis' },
  { code: 'FR', dial: '+33', name: 'France' },
  { code: 'GA', dial: '+241', name: 'Gabon' },
  { code: 'GH', dial: '+233', name: 'Ghana' },
  { code: 'GN', dial: '+224', name: 'Guinée' },
  { code: 'GQ', dial: '+240', name: 'Guinée équatoriale' },
  { code: 'IN', dial: '+91', name: 'Inde' },
  { code: 'IT', dial: '+39', name: 'Italie' },
  { code: 'KE', dial: '+254', name: 'Kenya' },
  { code: 'MG', dial: '+261', name: 'Madagascar' },
  { code: 'ML', dial: '+223', name: 'Mali' },
  { code: 'MA', dial: '+212', name: 'Maroc' },
  { code: 'MR', dial: '+222', name: 'Mauritanie' },
  { code: 'NE', dial: '+227', name: 'Niger' },
  { code: 'NG', dial: '+234', name: 'Nigeria' },
  { code: 'NL', dial: '+31', name: 'Pays-Bas' },
  { code: 'PT', dial: '+351', name: 'Portugal' },
  { code: 'CD', dial: '+243', name: 'RD Congo' },
  { code: 'GB', dial: '+44', name: 'Royaume-Uni' },
  { code: 'RW', dial: '+250', name: 'Rwanda' },
  { code: 'SN', dial: '+221', name: 'Sénégal' },
  { code: 'CH', dial: '+41', name: 'Suisse' },
  { code: 'TD', dial: '+235', name: 'Tchad' },
  { code: 'TG', dial: '+228', name: 'Togo' },
  { code: 'TN', dial: '+216', name: 'Tunisie' },
  { code: 'TR', dial: '+90', name: 'Turquie' },
];

const kycStyles = `
  .sim-note { padding: 9px 12px; background: #fff4dc; border-left: 3px solid #9a6a32; color: #744c1d; font-size: 12.5px; }
  .fields-grid, .capture-grid, .summary-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .span-2, .capture-box.full { grid-column: 1 / -1; }
  .strength-bar { height: 5px; background: #e2e8f0; border-radius: 999px; overflow: hidden; margin-top: 4px; }
  .strength-fill { height: 100%; }
  .strength-fill.weak { width: 33%; background: #dc2626; }
  .strength-fill.medium { width: 66%; background: #d97706; }
  .strength-fill.strong { width: 100%; background: #16a34a; }
  .capture-box { border: 1px solid #cbd5e1; border-radius: 4px; background: #f8fafc; padding: 12px; display: flex; flex-direction: column; gap: 10px; }
  .capture-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 13px; }
  .req-tag { font: 700 11px/1.2 inherit; color: #173a63; background: #e8eff6; padding: 2px 7px; border-radius: 999px; }
  .req-tag.opt { color: #64748b; background: #e2e8f0; }
  .preview-frame { aspect-ratio: 1.586 / 1; background: #e2e8f0; border-radius: 3px; overflow: hidden; display: grid; place-items: center; color: #64748b; font-size: 12px; text-align: center; padding: 8px; }
  .preview-frame.selfie { aspect-ratio: 16 / 9; max-height: 170px; width: 100%; }
  .preview-frame img, .thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .capture-actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .capture-actions .btn { flex: 1; padding: 7px 10px; font-size: 12.5px; text-align: center; }
  .file-label { position: relative; overflow: hidden; cursor: pointer; display: inline-flex; justify-content: center; align-items: center; }
  .file-label input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; height: 100%; }
  .summary-grid { gap: 10px; background: #f8fafc; border: 1px solid #dfe5ec; border-radius: 4px; padding: 14px; font-size: 13px; }
  .summary-item span { display: block; font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: .04em; }
  .thumb-row { display: flex; gap: 10px; flex-wrap: wrap; }
  .thumb { width: 128px; border: 1px solid #cbd5e1; border-radius: 3px; overflow: hidden; background: #fff; }
  .thumb img { height: 76px; }
  .thumb span { display: block; font: 700 11px/1.3 inherit; text-align: center; padding: 3px; color: #334155; }
  .check { flex-direction: row; align-items: flex-start; gap: 8px; font-size: 12.5px; line-height: 1.45; cursor: pointer; }
  .check input { width: auto; min-width: 0; margin-top: 2px; }
  .wizard-footer { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-top: 12px; border-top: 1px solid #e2e8f0; }
  .field-group { display: flex; flex-direction: column; gap: 4px; }
  .field-label { font-size: 13px; color: #334155; }
  .phone-row { display: grid; grid-template-columns: 116px 1fr; gap: 6px; align-items: stretch; }
  @media (max-width: 680px) { .stepper { grid-template-columns: repeat(2, 1fr); } .fields-grid, .capture-grid, .summary-grid { grid-template-columns: 1fr; } .auth-header, .auth-body { padding-left: 18px; padding-right: 18px; } }
`;

@Component({
  selector: 'app-register',
  imports: [FormsModule, RouterLink, BrandLogoComponent],
  template: `
    <div class="auth-page">
      <form class="auth-card kyc-card" (ngSubmit)="onFormSubmit()">
        <div class="auth-header">
          <div class="top-line">
            <a routerLink="/" class="auth-brand">
              <app-brand-logo variant="dark" [compact]="true" />
              <span>KoraPay</span>
            </a>
            <span class="req-tag">Multi-devises · XAF / EUR / USD</span>
          </div>
          <h1>Ouvrir un compte sécurisé</h1>
          <p class="sub">Vérification d'identité (KYC) requise pour protéger vos portefeuilles.</p>
        </div>

        <div class="auth-body">
          <div class="sim-note">
            <strong>Mode simulation :</strong> aucune transaction réelle n'est effectuée. Pour vos tests, utilisez une image ou une carte fictive à la place d'une vraie CNI.
          </div>

        <nav class="stepper" aria-label="Étapes d'inscription">
          @for (s of steps; track s.id) {
            <button
              type="button"
              class="step"
              [class.active]="step() === s.id"
              [class.done]="step() > s.id"
              [disabled]="s.id > step()"
              (click)="step.set(s.id)">
              <span class="step-num">{{ step() > s.id ? '✓' : s.id }}</span>
              <span>{{ s.label }}</span>
            </button>
          }
        </nav>

        @switch (step()) {
          @case (1) {
            <div class="fields-grid">
              <label>
                Prénom(s) *
                <input name="firstName" [(ngModel)]="firstName" required placeholder="Ex. : Ulrich" autocomplete="given-name" />
              </label>
              <label>
                Nom(s) *
                <input name="lastName" [(ngModel)]="lastName" required placeholder="Ex. : Mervy" autocomplete="family-name" />
              </label>
              <label>
                Adresse email *
                <input type="email" name="email" [(ngModel)]="email" required placeholder="nom@exemple.com" autocomplete="email" />
              </label>
              <div class="field-group">
                <span class="field-label">Téléphone *</span>
                <div class="phone-row">
                  <div class="dial-wrap" (click)="$event.stopPropagation()">
                    <button
                      type="button"
                      class="dial-trigger"
                      aria-label="Choisir l'indicatif pays"
                      [attr.aria-expanded]="dialMenuOpen()"
                      (click)="toggleDialMenu($event)">
                      <span>{{ dialCode }} ({{ dialIso() }})</span>
                      <span aria-hidden="true">▾</span>
                    </button>

                    @if (dialMenuOpen()) {
                      <div class="dial-menu" role="listbox">
                        <input
                          type="search"
                          class="dial-search"
                          name="dialSearch"
                          [ngModel]="dialQuery()"
                          (ngModelChange)="dialQuery.set($event)"
                          placeholder="Rechercher un pays…" />
                        <div class="dial-list">
                          @for (c of filteredDialCountries(); track c.code) {
                            <button
                              type="button"
                              class="dial-opt"
                              [class.active]="c.code === dialIso()"
                              (click)="selectDial(c)">
                              <span>{{ c.name }} ({{ c.code }})</span>
                              <strong class="mono">{{ c.dial }}</strong>
                            </button>
                          } @empty {
                            <span class="small muted" style="padding: 8px">Aucun pays trouvé</span>
                          }
                        </div>
                      </div>
                    }
                  </div>
                  <input name="phone" [(ngModel)]="phone" required inputmode="tel" placeholder="Numéro de téléphone" autocomplete="tel-national" />
                </div>
              </div>
              <label>
                Mot de passe * (8 car., lettre + chiffre)
                <input type="password" name="password" [(ngModel)]="password" required minlength="8" autocomplete="new-password" />
                @if (password) {
                  <div class="strength-bar" aria-hidden="true">
                    <div class="strength-fill" [class]="passwordStrength().cls"></div>
                  </div>
                  <span class="small muted">Robustesse : {{ passwordStrength().label }}</span>
                }
              </label>
              <label>
                Confirmer le mot de passe *
                <input type="password" name="confirmPassword" [(ngModel)]="confirmPassword" required autocomplete="new-password" />
              </label>
              <label>
                Code PIN de transaction * (4 à 6 chiffres)
                <input type="password" name="pin" [(ngModel)]="pin" required inputmode="numeric" maxlength="6" placeholder="Ex. : 2468" autocomplete="off" />
              </label>
              <label>
                Confirmer le code PIN *
                <input type="password" name="confirmPin" [(ngModel)]="confirmPin" required inputmode="numeric" maxlength="6" placeholder="Répéter le PIN" autocomplete="off" />
              </label>
            </div>
          }

          @case (2) {
            <div class="fields-grid">
              <label>
                Date de naissance * (18 ans min.)
                <input type="date" name="birthDate" [(ngModel)]="birthDate" [max]="maxBirthDate" required />
              </label>
              <label>
                Lieu de naissance *
                <input name="birthPlace" [(ngModel)]="birthPlace" required placeholder="Ville / Pays de naissance" />
              </label>
              <label>
                Nationalité *
                <input name="nationality" [(ngModel)]="nationality" required placeholder="Ex. : Camerounaise, Ivoirienne, Française" />
              </label>
              <label>
                Pays de résidence *
                <input name="country" [(ngModel)]="country" list="countries-list" required placeholder="Sélectionner ou saisir" />
                <datalist id="countries-list">
                  @for (c of dialCountries; track c.code) { <option [value]="c.name"></option> }
                </datalist>
              </label>
              <label>
                Ville de résidence *
                <input name="city" [(ngModel)]="city" required placeholder="Ex. : Douala, Abidjan, Paris" />
              </label>
              <label>
                Quartier / Adresse complète *
                <input name="address" [(ngModel)]="address" required placeholder="Numéro, rue ou quartier" />
              </label>
              <label>
                Profession / Activité
                <input name="profession" [(ngModel)]="profession" placeholder="Ex. : Commerçant, Ingénieur" />
              </label>
              <label>
                Source principale des fonds
                <select name="fundsSource" [(ngModel)]="fundsSource">
                  <option value="">Sélectionner…</option>
                  <option value="Salaire">Salaire</option>
                  <option value="Commerce / Entreprise">Commerce / Entreprise</option>
                  <option value="Épargne personnelle">Épargne personnelle</option>
                  <option value="Prestation / Freelance">Prestation / Freelance</option>
                  <option value="Transfert familial">Transfert familial</option>
                  <option value="Autre">Autre</option>
                </select>
              </label>
            </div>
          }

          @case (3) {
            <div class="fields-grid">
              <label class="span-2">
                Type de pièce d'identité *
                <select name="idType" [(ngModel)]="idType">
                  <option value="CNI">CNI — Carte Nationale d'Identité</option>
                  <option value="PASSPORT">Passeport</option>
                  <option value="RESIDENCE_CARD">Carte de séjour</option>
                  <option value="DRIVER_LICENSE">Permis de conduire</option>
                </select>
              </label>
              <label class="span-2">
                Numéro de la pièce *
                <input name="idNumber" [(ngModel)]="idNumber" required maxlength="40" placeholder="Numéro figurant sur la pièce" class="mono" />
              </label>
              <label>
                Date de délivrance *
                <input type="date" name="idIssueDate" [(ngModel)]="idIssueDate" [max]="todayIso" required />
              </label>
              <label>
                Date d'expiration *
                <input type="date" name="idExpiryDate" [(ngModel)]="idExpiryDate" [min]="todayIso" required />
              </label>
            </div>

            <div class="capture-grid">
              <div class="capture-box">
                <div class="capture-head">
                  <strong>Recto de la pièce</strong>
                  <span class="req-tag">Obligatoire</span>
                </div>
                <div class="preview-frame">
                  @if (frontDoc(); as d) {
                    <img [src]="d.previewUrl" alt="Aperçu recto de la pièce d'identité" />
                  } @else {
                    <span>Cadrez la face avant lisible, sans reflet</span>
                  }
                </div>
                <div class="capture-actions">
                  <button type="button" class="btn" (click)="openCamera('front')">{{ frontDoc() ? 'Reprendre' : 'Ouvrir la caméra' }}</button>
                  <label class="btn ghost file-label">
                    Importer
                    <input type="file" accept="image/jpeg,image/png,image/webp" (change)="onFilePicked('front', $event)" />
                  </label>
                </div>
              </div>

              @if (needsBack()) {
                <div class="capture-box">
                  <div class="capture-head">
                    <strong>Verso de la pièce</strong>
                    <span class="req-tag">Obligatoire</span>
                  </div>
                  <div class="preview-frame">
                    @if (backDoc(); as d) {
                      <img [src]="d.previewUrl" alt="Aperçu verso de la pièce d'identité" />
                    } @else {
                      <span>Cadrez la face arrière (mentions & signature)</span>
                    }
                  </div>
                  <div class="capture-actions">
                    <button type="button" class="btn" (click)="openCamera('back')">{{ backDoc() ? 'Reprendre' : 'Ouvrir la caméra' }}</button>
                    <label class="btn ghost file-label">
                      Importer
                      <input type="file" accept="image/jpeg,image/png,image/webp" (change)="onFilePicked('back', $event)" />
                    </label>
                  </div>
                </div>
              }

              <div class="capture-box full">
                <div class="capture-head">
                  <strong>Selfie de vérification (preuve de vie)</strong>
                  <span class="req-tag opt">Recommandé</span>
                </div>
                <div class="preview-frame selfie">
                  @if (selfieDoc(); as d) {
                    <img [src]="d.previewUrl" alt="Aperçu selfie de vérification" />
                  } @else {
                    <span>Photo du visage bien éclairé pour renforcer la sécurité</span>
                  }
                </div>
                <div class="capture-actions">
                  <button type="button" class="btn ghost" (click)="openCamera('selfie')">{{ selfieDoc() ? 'Reprendre le selfie' : 'Prendre un selfie' }}</button>
                  <label class="btn ghost file-label">
                    Importer
                    <input type="file" accept="image/jpeg,image/png,image/webp" (change)="onFilePicked('selfie', $event)" />
                  </label>
                  @if (selfieDoc()) {
                    <button type="button" class="btn danger" (click)="clearDoc('selfie')">Retirer</button>
                  }
                </div>
              </div>
            </div>
          }

          @case (4) {
            <div class="summary-grid">
              <div class="summary-item"><span>Titulaire</span><strong>{{ firstName }} {{ lastName }}</strong></div>
              <div class="summary-item"><span>Email</span><strong>{{ email }}</strong></div>
              <div class="summary-item"><span>Téléphone</span><strong>{{ dialCode }} {{ phone }}</strong></div>
              <div class="summary-item"><span>Devises disponibles</span><strong>XAF (FCFA), EUR, USD</strong></div>
              <div class="summary-item"><span>Naissance</span><strong>{{ birthDate }} · {{ birthPlace }}</strong></div>
              <div class="summary-item"><span>Résidence</span><strong>{{ address }}, {{ city }}, {{ country }}</strong></div>
              <div class="summary-item"><span>Pièce d'identité</span><strong>{{ docLabel(idType) }}</strong></div>
              <div class="summary-item"><span>Numéro (masqué)</span><strong class="mono">{{ maskedId() }}</strong></div>
              <div class="summary-item"><span>Validité</span><strong>{{ idIssueDate }} → {{ idExpiryDate }}</strong></div>
              <div class="summary-item"><span>Sécurité</span><strong>Mot de passe + Code PIN</strong></div>
            </div>

            <div class="thumb-row">
              @if (frontDoc(); as d) {
                <div class="thumb"><img [src]="d.previewUrl" alt="Recto" /><span>Recto</span></div>
              }
              @if (needsBack() && backDoc(); as d) {
                <div class="thumb"><img [src]="d.previewUrl" alt="Verso" /><span>Verso</span></div>
              }
              @if (selfieDoc(); as d) {
                <div class="thumb"><img [src]="d.previewUrl" alt="Selfie" /><span>Selfie</span></div>
              }
            </div>

            <label class="check">
              <input type="checkbox" name="consentAccepted" [(ngModel)]="consentAccepted" />
              <span>J'accepte les conditions d'utilisation et le stockage sécurisé des documents dans cet environnement de <strong>simulation (XAF, EUR, USD)</strong>.</span>
            </label>
            <label class="check">
              <input type="checkbox" name="accuracyConfirmed" [(ngModel)]="accuracyConfirmed" />
              <span>Je confirme avoir au moins 18 ans et que les informations saisies correspondent à la pièce présentée.</span>
            </label>
          }
        }

        @if (error()) { <div class="alert error" style="margin: 0">{{ error() }}</div> }

        <div class="wizard-footer">
          @if (step() === 1) {
            <a routerLink="/login" class="btn ghost">Déjà inscrit ? Connexion</a>
          } @else {
            <button type="button" class="btn ghost" [disabled]="loading()" (click)="prevStep()">← Précédent</button>
          }

          @if (step() < 4) {
            <button type="button" class="btn" (click)="nextStep()">Continuer →</button>
          } @else {
            <button type="submit" class="btn" [disabled]="loading() || !consentAccepted || !accuracyConfirmed">
              {{ loading() ? 'Envoi du dossier…' : 'Créer mon compte' }}
            </button>
          }
        </div>
        </div>
      </form>
    </div>

    @if (cameraOpen()) {
      <div class="modal-backdrop" (click)="closeCamera()">
        <div class="modal cam-modal" role="dialog" aria-modal="true" aria-labelledby="cam-title" (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2 id="cam-title">{{ cameraTitle() }}</h2>
            <button class="modal-close" type="button" aria-label="Fermer" (click)="closeCamera()">×</button>
          </div>
          <div class="modal-body">
            @if (cameraError()) {
              <div class="alert error" style="margin: 0">{{ cameraError() }}</div>
            } @else {
              <div class="cam-stage">
                <video #videoEl autoplay playsinline muted [class.mirrored]="facingMode === 'user'"></video>
                <div class="cam-guide" aria-hidden="true">
                  <div [class]="cameraSlot === 'selfie' ? 'guide-oval' : 'guide-card'"></div>
                </div>
              </div>
              <p class="cam-tip">
                @if (cameraSlot === 'selfie') {
                  Placez votre visage dans l'ovale dans un endroit bien éclairé.
                } @else {
                  Alignez les 4 bords de la pièce dans le cadre pointillé avant de capturer.
                }
              </p>
            }
          </div>
          <div class="modal-actions">
            <button class="btn ghost" type="button" (click)="closeCamera()">Annuler</button>
            <div style="display: flex; gap: 8px">
              <button class="btn ghost" type="button" (click)="switchCamera()" [disabled]="!!cameraError()">Inverser caméra</button>
              <button class="btn" type="button" (click)="snapPhoto()" [disabled]="!streamReady()">Capturer</button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
  styles: `${authStyles}\n${kycStyles}`,
})
export class RegisterComponent implements OnDestroy {
  private auth = inject(AuthService);
  private router = inject(Router);
  private notify = inject(NotifyService);
  private videoEl = viewChild<ElementRef<HTMLVideoElement>>('videoEl');

  readonly steps = [
    { id: 1, label: 'Compte' },
    { id: 2, label: 'Identité' },
    { id: 3, label: 'Pièce & caméra' },
    { id: 4, label: 'Validation' },
  ];
  readonly dialCountries = DIAL_COUNTRIES;
  readonly todayIso = new Date().toISOString().slice(0, 10);
  readonly maxBirthDate = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 18);
    return d.toISOString().slice(0, 10);
  })();

  step = signal(1);
  loading = signal(false);
  error = signal<string | null>(null);

  // Étape 1
  firstName = '';
  lastName = '';
  email = '';
  dialCode = '+237';
  dialIso = signal('CM');
  dialMenuOpen = signal(false);
  dialQuery = signal('');
  phone = '';
  password = '';
  confirmPassword = '';
  pin = '';
  confirmPin = '';

  // Étape 2
  birthDate = '';
  birthPlace = '';
  nationality = '';
  country = '';
  city = '';
  address = '';
  profession = '';
  fundsSource = '';

  // Étape 3
  idType: IdDocType = 'CNI';
  idNumber = '';
  idIssueDate = '';
  idExpiryDate = '';
  frontDoc = signal<CapturedDoc | null>(null);
  backDoc = signal<CapturedDoc | null>(null);
  selfieDoc = signal<CapturedDoc | null>(null);

  // Étape 4
  consentAccepted = false;
  accuracyConfirmed = false;

  // Caméra
  cameraOpen = signal(false);
  cameraError = signal<string | null>(null);
  streamReady = signal(false);
  cameraSlot: CaptureSlot = 'front';
  facingMode: 'environment' | 'user' = 'environment';
  private mediaStream: MediaStream | null = null;

  needsBack = computed(() => this.idType !== 'PASSPORT');

  filteredDialCountries = computed(() => {
    const q = this.dialQuery().trim().toLowerCase();
    if (!q) return this.dialCountries;
    return this.dialCountries.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || c.dial.includes(q),
    );
  });

  toggleDialMenu(event: Event): void {
    event.stopPropagation();
    const opening = !this.dialMenuOpen();
    this.dialMenuOpen.set(opening);
    if (opening) this.dialQuery.set('');
  }

  selectDial(c: DialCountry): void {
    this.dialCode = c.dial;
    this.dialIso.set(c.code);
    this.dialMenuOpen.set(false);
  }

  cameraTitle = computed(() => {
    if (this.cameraSlot === 'front') return 'Scanner le recto de la pièce';
    if (this.cameraSlot === 'back') return 'Scanner le verso de la pièce';
    return 'Prendre un selfie de vérification';
  });

  docLabel(t: IdDocType): string {
    return DOC_TYPE_LABELS[t];
  }

  maskedId(): string {
    const clean = this.idNumber.trim().toUpperCase().replace(/\s+/g, '');
    if (clean.length <= 4) return '•'.repeat(clean.length);
    return '•'.repeat(clean.length - 4) + clean.slice(-4);
  }

  passwordStrength(): { cls: string; label: string } {
    const p = this.password;
    let score = 0;
    if (p.length >= 8) score++;
    if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++;
    if (/\d/.test(p)) score++;
    if (/[^a-zA-Z0-9]/.test(p) || p.length >= 12) score++;
    if (score >= 4) return { cls: 'strong', label: 'Forte' };
    if (score >= 2) return { cls: 'medium', label: 'Moyenne' };
    return { cls: 'weak', label: 'Faible' };
  }

  prevStep(): void {
    this.error.set(null);
    this.step.update((n) => Math.max(1, n - 1));
  }

  nextStep(): void {
    const msg = this.validateStep(this.step());
    if (msg) {
      this.error.set(msg);
      return;
    }
    this.error.set(null);
    this.step.update((n) => Math.min(4, n + 1));
  }

  private validateStep(s: number): string | null {
    if (s === 1) {
      if (this.firstName.trim().length < 2 || this.lastName.trim().length < 2)
        return 'Renseignez votre prénom et votre nom.';
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(this.email.trim()))
        return 'Adresse email invalide.';
      const phoneDigits = this.phone.replace(/\D/g, '');
      if (phoneDigits.length < 7)
        return 'Renseignez un numéro de téléphone valide.';
      if (this.password.length < 8 || !/[a-zA-Z]/.test(this.password) || !/\d/.test(this.password))
        return 'Le mot de passe doit contenir au moins 8 caractères, dont une lettre et un chiffre.';
      if (this.password !== this.confirmPassword)
        return 'Les mots de passe ne correspondent pas.';
      if (!/^\d{4,6}$/.test(this.pin.trim()))
        return 'Le code PIN de transaction doit contenir entre 4 et 6 chiffres.';
      if (this.pin !== this.confirmPin)
        return 'Les codes PIN ne correspondent pas.';
    }
    if (s === 2) {
      if (!this.birthDate || this.birthDate > this.maxBirthDate)
        return 'Vous devez avoir au moins 18 ans pour ouvrir un compte.';
      if (this.birthPlace.trim().length < 2) return 'Le lieu de naissance est obligatoire.';
      if (this.nationality.trim().length < 2) return 'La nationalité est obligatoire.';
      if (this.country.trim().length < 2) return 'Le pays de résidence est obligatoire.';
      if (this.city.trim().length < 2) return 'La ville de résidence est obligatoire.';
      if (this.address.trim().length < 3) return 'Le quartier / adresse complète est obligatoire.';
    }
    if (s === 3) {
      if (this.idNumber.trim().length < 5)
        return 'Le numéro de pièce d’identité doit contenir au moins 5 caractères.';
      if (!this.idIssueDate || this.idIssueDate > this.todayIso)
        return 'La date de délivrance est invalide ou dans le futur.';
      if (!this.idExpiryDate || this.idExpiryDate <= this.todayIso)
        return 'La pièce d’identité est expirée.';
      if (this.idExpiryDate <= this.idIssueDate)
        return 'La date d’expiration doit être postérieure à la date de délivrance.';
      if (!this.frontDoc())
        return 'Veuillez capturer ou importer le recto de votre pièce d’identité.';
      if (this.needsBack() && !this.backDoc())
        return 'Veuillez capturer ou importer le verso de votre pièce d’identité.';
    }
    return null;
  }

  async openCamera(slot: CaptureSlot): Promise<void> {
    this.cameraSlot = slot;
    this.facingMode = slot === 'selfie' ? 'user' : 'environment';
    this.cameraError.set(null);
    this.streamReady.set(false);
    this.cameraOpen.set(true);
    await this.startStream();
  }

  async switchCamera(): Promise<void> {
    this.facingMode = this.facingMode === 'user' ? 'environment' : 'user';
    await this.startStream();
  }

  private async startStream(): Promise<void> {
    this.stopStream();
    if (!navigator.mediaDevices?.getUserMedia) {
      this.cameraError.set("La caméra n'est pas disponible sur ce navigateur (utilisez HTTPS/localhost ou le bouton Importer).");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: this.facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      this.mediaStream = stream;
      setTimeout(() => {
        const video = this.videoEl()?.nativeElement;
        if (video) {
          video.srcObject = stream;
          video.play().catch(() => {});
          this.streamReady.set(true);
        }
      });
    } catch {
      this.cameraError.set("Impossible d'accéder à la caméra. Autorisez l'accès ou utilisez le bouton Importer.");
    }
  }

  snapPhoto(): void {
    const video = this.videoEl()?.nativeElement;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxW = 1400;
    const scale = Math.min(1, maxW / video.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (this.facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        this.setDoc(this.cameraSlot, blob, `${this.cameraSlot}-${Date.now()}.jpg`);
        this.closeCamera();
      },
      'image/jpeg',
      0.88,
    );
  }

  closeCamera(): void {
    this.stopStream();
    this.cameraOpen.set(false);
    this.cameraError.set(null);
    this.streamReady.set(false);
  }

  private stopStream(): void {
    this.mediaStream?.getTracks().forEach((t) => t.stop());
    this.mediaStream = null;
  }

  onFilePicked(slot: CaptureSlot, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.error.set('Format non supporté. Utilisez JPEG, PNG ou WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.error.set('Image trop volumineuse (maximum 5 Mo).');
      return;
    }
    this.error.set(null);
    this.setDoc(slot, file, file.name);
  }

  clearDoc(slot: CaptureSlot): void {
    this.revokeSlot(slot);
    if (slot === 'front') this.frontDoc.set(null);
    else if (slot === 'back') this.backDoc.set(null);
    else this.selfieDoc.set(null);
  }

  private setDoc(slot: CaptureSlot, blob: Blob, fileName: string): void {
    this.revokeSlot(slot);
    const doc: CapturedDoc = { blob, fileName, previewUrl: URL.createObjectURL(blob) };
    if (slot === 'front') this.frontDoc.set(doc);
    else if (slot === 'back') this.backDoc.set(doc);
    else this.selfieDoc.set(doc);
  }

  private revokeSlot(slot: CaptureSlot): void {
    const prev = slot === 'front' ? this.frontDoc() : slot === 'back' ? this.backDoc() : this.selfieDoc();
    if (prev) URL.revokeObjectURL(prev.previewUrl);
  }

  @HostListener('document:click')
  onDocClick(): void {
    if (this.dialMenuOpen()) this.dialMenuOpen.set(false);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.dialMenuOpen()) this.dialMenuOpen.set(false);
    if (this.cameraOpen()) this.closeCamera();
  }

  onFormSubmit(): void {
    if (this.step() < 4) {
      this.nextStep();
      return;
    }
    for (const s of [1, 2, 3]) {
      const err = this.validateStep(s);
      if (err) {
        this.step.set(s);
        this.error.set(err);
        return;
      }
    }
    if (!this.consentAccepted || !this.accuracyConfirmed) {
      this.error.set('Veuillez cocher les deux confirmations obligatoires.');
      return;
    }

    const phoneRaw = this.phone.trim();
    const phoneClean = phoneRaw.startsWith('+')
      ? phoneRaw.replace(/[\s-]+/g, '')
      : `${this.dialCode}${phoneRaw.replace(/[\s-]+/g, '')}`;
    const fd = new FormData();
    fd.append('firstName', this.firstName.trim());
    fd.append('lastName', this.lastName.trim());
    fd.append('email', this.email.trim());
    fd.append('phone', phoneClean);
    fd.append('password', this.password);
    fd.append('pin', this.pin.trim());
    fd.append('birthDate', this.birthDate);
    fd.append('birthPlace', this.birthPlace.trim());
    fd.append('nationality', this.nationality.trim());
    fd.append('country', this.country.trim());
    fd.append('city', this.city.trim());
    fd.append('address', this.address.trim());
    if (this.profession.trim()) fd.append('profession', this.profession.trim());
    if (this.fundsSource.trim()) fd.append('fundsSource', this.fundsSource.trim());
    fd.append('idType', this.idType);
    fd.append('idNumber', this.idNumber.trim());
    fd.append('idIssueDate', this.idIssueDate);
    fd.append('idExpiryDate', this.idExpiryDate);
    fd.append('consentAccepted', 'true');

    const front = this.frontDoc();
    if (front) fd.append('idFront', front.blob, front.fileName);
    const back = this.backDoc();
    if (this.needsBack() && back) fd.append('idBack', back.blob, back.fileName);
    const selfie = this.selfieDoc();
    if (selfie) fd.append('selfie', selfie.blob, selfie.fileName);

    this.loading.set(true);
    this.error.set(null);
    this.auth.registerKyc(fd).subscribe({
      next: (r) => {
        this.notify.success('Compte créé avec succès', `Bienvenue ${r.user.fullName} ! Votre dossier KYC est en cours de vérification.`);
        this.router.navigate(['/app/wallets']);
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.notify.error("Échec de l'inscription", errorMessage(e));
        this.loading.set(false);
      },
    });
  }

  ngOnDestroy(): void {
    this.stopStream();
    this.revokeSlot('front');
    this.revokeSlot('back');
    this.revokeSlot('selfie');
  }
}
