import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrandLogoComponent } from '../../shared/brand-logo.component';

@Component({
  selector: 'app-home',
  imports: [RouterLink, BrandLogoComponent],
  template: `
    <header class="site-header">
      <a class="brand" routerLink="/">
        <app-brand-logo variant="dark" subtitle="Simulation financière" />
      </a>
      <nav aria-label="Navigation principale">
        <a href="#fonctionnalites">Fonctionnalités</a>
        <a href="#securite">Sécurité</a>
        <a routerLink="/login" class="text-link">Connexion</a>
        <a routerLink="/register" class="btn btn-primary">Créer un compte</a>
      </nav>
    </header>

    <main>
      <section class="hero">
        <div class="hero-copy">
          <p class="eyebrow">PLATEFORME DE SIMULATION</p>
          <h1>Gérez vos portefeuilles avec méthode.</h1>
          <p class="lead">
            Organisez vos soldes, suivez vos opérations et simulez les transferts
            dans un environnement clairement identifié comme non bancaire.
          </p>
          <div class="actions">
            <a routerLink="/register" class="btn btn-primary">Ouvrir un compte simulé</a>
            <a routerLink="/login" class="btn btn-secondary">Se connecter</a>
          </div>
          <p class="notice">Aucune transaction financière réelle n’est effectuée.</p>
        </div>

        <figure class="hero-visual">
          <img src="/home-wallet.jpg" alt="Pièces de monnaie avec une pousse verte" />
          <figcaption>
            <strong>Suivi des opérations</strong>
            <span>Une lecture claire des mouvements simulés</span>
          </figcaption>
        </figure>
      </section>

      <section id="fonctionnalites" class="features">
        <div>
          <span class="section-number">01</span>
          <h2>Plusieurs portefeuilles</h2>
          <p>Organisez vos soldes par devise et consultez la situation de chacun.</p>
        </div>
        <div>
          <span class="section-number">02</span>
          <h2>Opérations suivies</h2>
          <p>Retrouvez les dépôts, retraits et transferts dans un historique traçable.</p>
        </div>
        <div>
          <span class="section-number">03</span>
          <h2>Contrôles de limites</h2>
          <p>Définissez des plafonds et visualisez les règles appliquées à chaque opération.</p>
        </div>
      </section>

      <section id="securite" class="security">
        <p class="eyebrow">CADRE DE SIMULATION</p>
        <h2>Des règles lisibles pour comprendre les opérations.</h2>
        <p>
          Les mouvements sont simulés, les références permettent le suivi et les
          actions sensibles sont enregistrées dans le journal d’activité.
        </p>
      </section>
    </main>

    <footer>
      <strong>KoraPay</strong>
      <span>Plateforme pédagogique de simulation — aucun service bancaire réel.</span>
    </footer>
  `,
  styles: `
    :host { display: block; min-height: 100vh; background: #f8fafc; color: #172033; }
    .site-header { height: 76px; display: flex; align-items: center; justify-content: space-between; padding: 0 6%; background: #fff; border-bottom: 1px solid #dfe5ec; }
    .brand { display: inline-flex; align-items: center; text-decoration: none; }
    nav { display: flex; align-items: center; gap: 26px; }
    nav a { color: #39445a; text-decoration: none; font-size: 14px; }
    .btn { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 0 18px; border: 1px solid transparent; font-weight: 700; text-decoration: none; }
    nav .btn { min-height: 38px; color: #fff; }
    .btn-primary { background: #173a63; color: #fff; }
    .btn-secondary { border-color: #aeb8c6; color: #173a63; background: #fff; }
    .hero { min-height: 620px; display: grid; grid-template-columns: minmax(320px, 520px) minmax(420px, 590px); gap: 9%; align-items: center; padding: 74px 6%; background: #eef2f6; }
    .eyebrow { color: #9a6a32; font-size: 12px; font-weight: 800; letter-spacing: .16em; margin: 0 0 18px; }
    h1 { font-family: Georgia, 'Times New Roman', serif; font-size: clamp(44px, 5vw, 68px); line-height: .98; letter-spacing: -.03em; margin: 0 0 24px; color: #172033; }
    .lead { color: #556176; font-size: 18px; line-height: 1.65; max-width: 560px; }
    .actions { display: flex; gap: 12px; margin-top: 30px; }
    .notice { color: #64748b; font-size: 12px; margin-top: 18px; }
    .hero-visual { margin: 0; background: #fff; border: 1px solid #cbd3df; }
    .hero-visual img { display: block; width: 100%; aspect-ratio: 16 / 10; object-fit: cover; }
    .hero-visual figcaption { display: flex; justify-content: space-between; gap: 18px; padding: 14px 16px; border-top: 1px solid #d7dee8; color: #64748b; font-size: 12px; }
    .hero-visual figcaption strong { color: #172033; }
    .features { display: grid; grid-template-columns: repeat(3, 1fr); gap: 48px; padding: 70px 6%; background: #fff; }
    .features div { border-top: 2px solid #173a63; padding-top: 18px; }
    .section-number { color: #9a6a32; font-family: Georgia, serif; }
    .features h2 { font-family: Georgia, serif; font-size: 24px; margin: 14px 0 10px; }
    .features p { color: #64748b; line-height: 1.6; }
    .security { padding: 70px 6%; background: #172033; color: #fff; }
    .security h2 { max-width: 720px; font-family: Georgia, serif; font-size: 38px; margin: 0 0 18px; }
    .security > p:last-child { max-width: 720px; color: #cbd5e1; line-height: 1.7; }
    footer { display: flex; justify-content: space-between; gap: 20px; padding: 24px 6%; background: #fff; color: #64748b; font-size: 12px; }
    @media (max-width: 900px) {
      .site-header { height: auto; padding: 16px 24px; }
      nav a:not(.btn):not(.text-link) { display: none; }
      .hero { grid-template-columns: 1fr; padding: 50px 24px; }
      .features { grid-template-columns: 1fr; gap: 28px; padding: 50px 24px; }
      .security { padding: 50px 24px; }
    }
    @media (max-width: 560px) {
      nav .text-link { display: none; }
      .actions { flex-direction: column; }
      .hero-visual figcaption { flex-direction: column; gap: 4px; }
      footer { flex-direction: column; }
    }
  `,
})
export class HomeComponent {}
