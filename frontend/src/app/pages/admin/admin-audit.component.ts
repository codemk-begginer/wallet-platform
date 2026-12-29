import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApiService } from '../../core/admin-api.service';
import { errorMessage } from '../../core/api.service';
import { actionLabel, actionTone } from '../../core/audit-labels';
import { AdminAuditRow, Page } from '../../core/models';

const PAGE_SIZE = 50;

@Component({
  selector: 'app-admin-audit',
  imports: [DatePipe, FormsModule, RouterLink],
  template: `
    <div class="page-header">
      <div>
        <p class="eyebrow">Traçabilité</p>
        <h1>Journal global</h1>
      </div>
    </div>
    <p class="muted intro">Toutes les actions de tous les comptes : connexions, opérations, décisions KYC et interventions des administrateurs.</p>

    <div class="card data-card">
      <form class="table-toolbar" (ngSubmit)="load(0)">
        <div class="filters">
          <label>Recherche
            <input name="q" [(ngModel)]="q" placeholder="Nom, email, référence, détail" class="search" />
          </label>
          <label>Action
            <select name="action" [(ngModel)]="action" (ngModelChange)="load(0)">
              <option value="">Toutes</option>
              @for (a of actions(); track a) { <option [value]="a">{{ label(a) }}</option> }
            </select>
          </label>
        </div>
        <button class="btn" type="submit">Rechercher</button>
      </form>

      <div class="table-body">
        @if (error()) {
          <div class="alert error">{{ error() }}</div>
        } @else {
          @if (page(); as p) {
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>Date</th><th>Compte</th><th>Action</th><th>Objet</th><th>Détails</th><th>IP</th></tr>
              </thead>
              <tbody>
                @for (r of p.items; track r.log.id) {
                  <tr>
                    <td class="nowrap small">{{ r.log.createdAt | date: 'dd/MM/yyyy HH:mm:ss' }}</td>
                    <td class="small">
                      @if (r.log.userId) {
                        <a [routerLink]="['/admin/users', r.log.userId]"><strong>{{ r.userName ?? 'Compte n° ' + r.log.userId }}</strong></a>
                        <span class="muted block">{{ r.userEmail }}</span>
                      } @else {
                        <span class="muted">Anonyme</span>
                      }
                    </td>
                    <td><span class="badge" [class]="tone(r.log.action)">{{ label(r.log.action) }}</span></td>
                    <td class="mono small">{{ r.log.entityType ?? '' }} {{ r.log.entityId ?? '' }}</td>
                    <td class="small">{{ r.log.details ?? '' }}</td>
                    <td class="small muted">{{ r.log.ipAddress ?? '' }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="muted">Aucune entrée.</td></tr>
                }
              </tbody>
            </table>
          </div>
          } @else {
            <p class="muted">Chargement…</p>
          }
        }
      </div>

      @if (page(); as p) {
        <div class="table-footer pager">
          <span class="muted small total">{{ p.total }} entrée(s)</span>
          <button class="btn ghost" (click)="load(p.page - 1)" [disabled]="p.page === 0">Précédent</button>
          <span>Page {{ p.page + 1 }} / {{ pages(p) }}</span>
          <button class="btn ghost" (click)="load(p.page + 1)" [disabled]="p.page + 1 >= pages(p)">Suivant</button>
        </div>
      }
    </div>
  `,
  styles: `
    .intro { margin: -10px 0 18px; }
    .search { width: 260px; }
    .table-body { padding: 4px 18px 12px; }
    .block { display: block; }
    .nowrap { white-space: nowrap; }
    td a { text-decoration: none; }
    .pager { margin-top: 0; }
    .total { margin-right: auto; }
  `,
})
export class AdminAuditComponent implements OnInit {
  private admin = inject(AdminApiService);

  q = '';
  action = '';
  page = signal<Page<AdminAuditRow> | null>(null);
  actions = signal<string[]>([]);
  error = signal<string | null>(null);

  label = actionLabel;
  tone = actionTone;

  ngOnInit(): void {
    this.load(0);
  }

  pages(p: Page<unknown>): number {
    return Math.max(1, Math.ceil(p.total / p.size));
  }

  load(page: number): void {
    this.error.set(null);
    this.admin.audit({ q: this.q, action: this.action, page, size: PAGE_SIZE }).subscribe({
      next: (p) => {
        this.page.set(p);
        this.actions.set(p.actions);
      },
      error: (e) => this.error.set(errorMessage(e)),
    });
  }
}
