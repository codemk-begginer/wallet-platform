import { Component, HostListener, inject } from '@angular/core';
import { NotifyService } from '../core/notify.service';

@Component({
  selector: 'app-notifications',
  template: `
    <div class="toast-stack" aria-live="polite">
      @for (t of notify.toasts(); track t.id) {
        <div class="toast" [class]="t.kind" role="status">
          <span class="toast-icon" aria-hidden="true">
            @switch (t.kind) {
              @case ('success') {
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.2 4.2L19 7"/></svg>
              }
              @case ('error') {
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 7v6"/><path d="M12 17h.01"/></svg>
              }
              @default {
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 11v6"/><path d="M12 7h.01"/></svg>
              }
            }
          </span>
          <div class="toast-text">
            <strong>{{ t.title }}</strong>
            @if (t.message) { <span>{{ t.message }}</span> }
          </div>
          <button type="button" class="toast-close" aria-label="Fermer" (click)="notify.dismiss(t.id)">×</button>
        </div>
      }
    </div>

    @if (notify.dialog(); as d) {
      <div class="modal-backdrop result-backdrop" (click)="notify.closeResult()">
        <div class="modal result-modal" [class]="d.kind" role="alertdialog" aria-modal="true" aria-labelledby="result-title" (click)="$event.stopPropagation()">
          <div class="result-hero">
            <div class="result-badge" aria-hidden="true">
              @if (d.kind === 'success') {
                <svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" /><path d="m15 27 7.5 7.5L37.5 19" /></svg>
              } @else {
                <svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" /><path d="m18 18 16 16M34 18 18 34" /></svg>
              }
            </div>
            <h2 id="result-title">{{ d.title }}</h2>
            @if (d.amount) { <p class="result-amount">{{ d.amount }}</p> }
            <p class="result-message">{{ d.message }}</p>
          </div>
          @if (d.details.length > 0) {
            <dl class="result-details">
              @for (row of d.details; track row.label) {
                <div>
                  <dt>{{ row.label }}</dt>
                  <dd [class.mono]="row.mono">{{ row.value }}</dd>
                </div>
              }
            </dl>
          }
          <div class="modal-actions result-actions">
            <span class="small muted">Simulation — aucun mouvement réel</span>
            <button class="btn" type="button" (click)="notify.closeResult()">Fermer</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    .toast-stack { position: fixed; top: 18px; right: 18px; z-index: 300; display: flex; flex-direction: column; gap: 10px; width: min(380px, calc(100vw - 36px)); pointer-events: none; }
    .toast { pointer-events: auto; display: flex; align-items: flex-start; gap: 11px; padding: 12px 12px 12px 14px; background: #fff; border: 1px solid #dfe5ec; border-left: 4px solid #173a63; border-radius: 4px; box-shadow: 0 14px 34px rgba(23, 32, 51, .18); animation: toast-in .22s ease-out; }
    .toast.success { border-left-color: #16a34a; }
    .toast.error { border-left-color: #dc2626; }
    .toast-icon { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; flex-shrink: 0; background: #eef3f8; color: #173a63; }
    .toast.success .toast-icon { background: #dcfce7; color: #15803d; }
    .toast.error .toast-icon { background: #fee2e2; color: #b91c1c; }
    .toast-icon svg { width: 15px; height: 15px; }
    .toast-text { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .toast-text strong { font-size: 13.5px; color: #172033; }
    .toast-text span { font-size: 12.5px; color: #475569; line-height: 1.4; overflow-wrap: anywhere; }
    .toast-close { border: 0; background: none; color: #94a3b8; font-size: 18px; line-height: 1; cursor: pointer; padding: 0 4px; }
    .toast-close:hover { color: #172033; }
    @keyframes toast-in { from { opacity: 0; transform: translateX(16px); } to { opacity: 1; transform: none; } }

    .result-backdrop { z-index: 250; }
    .result-modal { max-width: 420px; animation: pop-in .2s ease-out; }
    .result-hero { padding: 26px 24px 18px; text-align: center; background: linear-gradient(180deg, #f0fdf4, #fff); }
    .result-modal.error .result-hero { background: linear-gradient(180deg, #fef2f2, #fff); }
    .result-badge svg { width: 64px; height: 64px; fill: none; stroke-width: 3.2; stroke-linecap: round; stroke-linejoin: round; }
    .result-badge circle { fill: #dcfce7; stroke: #16a34a; }
    .result-badge path { stroke: #15803d; stroke-dasharray: 40; stroke-dashoffset: 40; animation: draw .45s .15s ease-out forwards; }
    .result-modal.error .result-badge circle { fill: #fee2e2; stroke: #dc2626; }
    .result-modal.error .result-badge path { stroke: #b91c1c; }
    .result-hero h2 { margin: 10px 0 4px; font-size: 19px; }
    .result-amount { margin: 2px 0 6px; font-size: 26px; font-weight: 800; letter-spacing: -.03em; color: #172033; }
    .result-message { margin: 0; color: #475569; line-height: 1.5; }
    .result-details { margin: 0; padding: 4px 24px 14px; }
    .result-details div { display: flex; justify-content: space-between; gap: 16px; padding: 8px 0; border-bottom: 1px dashed #e2e8f0; }
    .result-details div:last-child { border-bottom: 0; }
    .result-details dt { color: #64748b; font-size: 12.5px; }
    .result-details dd { margin: 0; font-weight: 700; font-size: 13px; text-align: right; overflow-wrap: anywhere; }
    .result-actions { background: #f8fafc; }
    @keyframes pop-in { from { opacity: 0; transform: scale(.96); } to { opacity: 1; transform: none; } }
    @keyframes draw { to { stroke-dashoffset: 0; } }
  `,
})
export class NotificationsComponent {
  notify = inject(NotifyService);

  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.notify.closeResult();
  }
}
