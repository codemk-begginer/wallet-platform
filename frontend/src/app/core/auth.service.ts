import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { ApiService } from './api.service';
import { AuthResponse, User } from './models';

const TOKEN_KEY = 'wallet.token';
const USER_KEY = 'wallet.user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private api = inject(ApiService);
  private router = inject(Router);

  private readonly userSignal = signal<User | null>(this.readUser());
  readonly user = this.userSignal.asReadonly();
  readonly isLoggedIn = computed(() => this.userSignal() !== null && this.token !== null);
  readonly isAdmin = computed(() => this.userSignal()?.role === 'ADMIN');

  /** Page d'accueil après connexion : l'espace admin pour un administrateur, le tableau de bord sinon. */
  homeUrl(): string {
    return this.isAdmin() ? '/admin' : '/app/dashboard';
  }

  get token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  login(email: string, password: string): Observable<AuthResponse> {
    return this.api.login(email, password).pipe(tap((r) => this.store(r)));
  }

  register(email: string, fullName: string, password: string): Observable<AuthResponse> {
    return this.api.register(email, fullName, password).pipe(tap((r) => this.store(r)));
  }

  registerKyc(formData: FormData): Observable<AuthResponse> {
    return this.api.registerKyc(formData).pipe(tap((r) => this.store(r)));
  }

  /** Relit le profil (statut KYC, rôle) depuis le serveur. */
  refreshUser(): Observable<User> {
    return this.api.me().pipe(
      tap((u) => {
        localStorage.setItem(USER_KEY, JSON.stringify(u));
        this.userSignal.set(u);
      }),
    );
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.userSignal.set(null);
    this.router.navigate(['/login']);
  }

  private store(r: AuthResponse): void {
    localStorage.setItem(TOKEN_KEY, r.token);
    localStorage.setItem(USER_KEY, JSON.stringify(r.user));
    this.userSignal.set(r.user);
  }

  private readUser(): User | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  }
}
