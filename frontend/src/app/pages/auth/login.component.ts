import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { errorMessage } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { NotifyService } from '../../core/notify.service';
import { BrandLogoComponent } from '../../shared/brand-logo.component';
import { authStyles } from './auth.styles';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, BrandLogoComponent],
  template: `
    <div class="auth-page">
      <form class="auth-card" (ngSubmit)="submit()">
        <div class="auth-header">
          <div class="top-line">
            <a routerLink="/" class="auth-brand">
              <app-brand-logo variant="dark" [compact]="true" />
              <span>KoraPay</span>
            </a>
          </div>
          <h1>Connexion</h1>
          <p class="sub">Plateforme financière multi-devises (simulation)</p>
        </div>

        <div class="auth-body">
          <label>Email <input type="email" name="email" [(ngModel)]="email" required autocomplete="username" /></label>
          <label>Mot de passe <input type="password" name="password" [(ngModel)]="password" required autocomplete="current-password" /></label>
          @if (error()) { <div class="alert error" style="margin: 0">{{ error() }}</div> }
          <button class="btn" type="submit" [disabled]="loading() || !email || !password">
            {{ loading() ? 'Connexion…' : 'Se connecter' }}
          </button>
          <p class="muted" style="margin: 0">Pas encore de compte ? <a routerLink="/register">Créer un compte</a></p>
        </div>
      </form>
    </div>
  `,
  styles: authStyles,
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  private notify = inject(NotifyService);

  email = '';
  password = '';
  loading = signal(false);
  error = signal<string | null>(null);

  submit(): void {
    this.loading.set(true);
    this.error.set(null);
    this.auth.login(this.email, this.password).subscribe({
      next: (r) => {
        this.notify.success(`Bienvenue, ${r.user.fullName}`, r.user.role === 'ADMIN' ? 'Connexion à l\'espace administrateur réussie.' : 'Connexion réussie.');
        this.router.navigateByUrl(this.auth.homeUrl());
      },
      error: (e) => {
        this.error.set(errorMessage(e));
        this.notify.error('Échec de la connexion', errorMessage(e));
        this.loading.set(false);
      },
    });
  }
}
