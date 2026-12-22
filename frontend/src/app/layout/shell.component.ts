import { Component, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { BrandLogoComponent } from '../shared/brand-logo.component';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, BrandLogoComponent],
  template: `
    <div class="layout">
      <aside class="sidebar">
        <div class="brand">
          <app-brand-logo variant="light" subtitle="Compte simulé" />
        </div>
        <nav>
          <a routerLink="/app/dashboard" routerLinkActive="active">Tableau de bord</a>
          <a routerLink="/app/wallets" routerLinkActive="active">Portefeuilles</a>
          <a routerLink="/app/transfer" routerLinkActive="active">Transférer</a>
          <a routerLink="/app/transactions" routerLinkActive="active">Historique</a>
          <a routerLink="/app/audit" routerLinkActive="active">Journal d'activité</a>
        </nav>
        <div class="user">
          <div>
            <strong>{{ auth.user()?.fullName }}</strong>
            <small>{{ auth.user()?.email }}</small>
          </div>
          <button class="btn ghost" type="button" (click)="openLogoutDialog()">Déconnexion</button>
        </div>
      </aside>
      <main class="content">
        <div class="sim-banner">Environnement de simulation : aucune transaction financière réelle n'est effectuée.</div>
        <router-outlet />
      </main>
    </div>

    @if (logoutDialogOpen()) {
      <div class="modal-backdrop" (click)="closeLogoutDialog()">
        <div
          class="modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-title"
          aria-describedby="logout-desc"
          (click)="$event.stopPropagation()">
          <div class="modal-header">
            <h2 id="logout-title">Confirmer la déconnexion</h2>
            <button class="modal-close" type="button" aria-label="Fermer" (click)="closeLogoutDialog()">×</button>
          </div>
          <div class="modal-body">
            <p id="logout-desc" class="muted">
              Voulez-vous vraiment vous déconnecter
              @if (auth.user()?.email; as email) {
                de <strong>{{ email }}</strong>
              } ?
            </p>
          </div>
          <div class="modal-actions">
            <button #cancelBtn class="btn ghost" type="button" (click)="closeLogoutDialog()">Annuler</button>
            <button class="btn danger" type="button" (click)="confirmLogout()">Se déconnecter</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    .layout { display: grid; grid-template-columns: 250px 1fr; min-height: 100vh; }
    .sidebar { background: #172033; color: #e2e8f0; display: flex; flex-direction: column; padding: 22px 16px; gap: 28px; }
    .brand { display: flex; align-items: center; padding: 0 4px; }
    .user small { display: block; color: #94a3b8; font-size: 12px; }
    nav { display: flex; flex-direction: column; gap: 4px; flex: 1; }
    nav a { color: #cbd5e1; text-decoration: none; padding: 10px 12px; border-left: 3px solid transparent; }
    nav a:hover { background: #22304a; }
    nav a.active { background: #22304a; border-left-color: #c6a16b; color: white; }
    .user { border-top: 1px solid #334155; padding-top: 14px; display: flex; flex-direction: column; gap: 10px; word-break: break-all; }
    .user .btn { color: #e2e8f0; border-color: #334155; }
    .content { padding: 24px 32px; overflow-x: auto; min-width: 0; }
    .sim-banner { background: #fff4dc; color: #744c1d; border-left: 3px solid #9a6a32; padding: 8px 12px; font-size: 13px; margin-bottom: 20px; }
    @media (max-width: 800px) {
      .layout { grid-template-columns: 1fr; }
      .sidebar { gap: 14px; }
      nav { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .user { display: grid; grid-template-columns: 1fr auto; align-items: center; }
      .content { padding: 20px 16px; }
    }
  `,
})
export class ShellComponent {
  auth = inject(AuthService);
  logoutDialogOpen = signal(false);
  private cancelBtn = viewChild<ElementRef<HTMLButtonElement>>('cancelBtn');

  openLogoutDialog(): void {
    this.logoutDialogOpen.set(true);
    setTimeout(() => this.cancelBtn()?.nativeElement.focus());
  }

  closeLogoutDialog(): void {
    this.logoutDialogOpen.set(false);
  }

  confirmLogout(): void {
    this.logoutDialogOpen.set(false);
    this.auth.logout();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.logoutDialogOpen()) this.closeLogoutDialog();
  }
}
