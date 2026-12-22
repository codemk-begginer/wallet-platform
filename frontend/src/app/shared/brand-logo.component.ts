import { Component, input } from '@angular/core';

@Component({
  selector: 'app-brand-logo',
  template: `
    <span class="kp-brand" [class.light]="variant() === 'light'" [class.compact]="compact()">
      <svg class="kp-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">
        <rect
          width="40"
          height="40"
          rx="6"
          [attr.fill]="variant() === 'light' ? '#ffffff' : '#172033'" />
        <rect
          x="10.5"
          y="9.5"
          width="4.6"
          height="21"
          rx="1.2"
          [attr.fill]="variant() === 'light' ? '#172033' : '#ffffff'" />
        <path
          d="M28.8 10.2 L16.2 20.1 L28.8 29.8"
          [attr.stroke]="variant() === 'light' ? '#172033' : '#ffffff'"
          stroke-width="4.4"
          stroke-linecap="square"
          stroke-linejoin="miter" />
        <rect x="26.4" y="9.5" width="4.4" height="4.4" rx="1" fill="#c6a16b" />
      </svg>

      @if (!compact()) {
        <span class="kp-wordmark">
          <strong>Kora<span>Pay</span></strong>
          @if (subtitle()) {
            <small>{{ subtitle() }}</small>
          }
        </span>
      }
    </span>
  `,
  styles: `
    .kp-brand { display: inline-flex; align-items: center; gap: 10px; text-decoration: none; }
    .kp-mark { width: 36px; height: 36px; flex-shrink: 0; display: block; }
    .kp-wordmark { display: flex; flex-direction: column; line-height: 1.1; }
    .kp-wordmark strong { font-family: 'Manrope Variable', 'Segoe UI', sans-serif; font-size: 17px; font-weight: 800; letter-spacing: -0.03em; color: #172033; }
    .kp-wordmark strong span { color: #173a63; }
    .kp-wordmark small { margin-top: 2px; font-size: 11px; font-weight: 500; color: #64748b; white-space: nowrap; }
    .kp-brand.light .kp-wordmark strong { color: #ffffff; }
    .kp-brand.light .kp-wordmark strong span { color: #c6a16b; }
    .kp-brand.light .kp-wordmark small { color: #94a3b8; }
    .kp-brand.compact .kp-mark { width: 28px; height: 28px; }
  `,
})
export class BrandLogoComponent {
  variant = input<'dark' | 'light'>('dark');
  subtitle = input<string>('');
  compact = input<boolean>(false);
}
