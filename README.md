# KoraPay — Plateforme financière multi-devises (simulation)

Aucune transaction financière réelle : les dépôts et retraits sont simulés.

| Couche   | Technologie                                   | Dossier     |
|----------|-----------------------------------------------|-------------|
| Backend  | Scala 2.13, Play Framework 3, Anorm, JWT       | `backend/`  |
| Frontend | TypeScript, Angular 19 (composants standalone) | `frontend/` |
| Base     | Oracle Database Free 23 (Docker)               | `docker-compose.yml` |

## Démarrage

Prérequis : Java 17+, Node 20+, Docker Desktop, sbt (installé ici dans `C:\Users\Dell\tools\sbt\bin`).

```powershell
# 1. Base Oracle (premier démarrage : quelques minutes)
docker compose up -d

# 2. Backend sur http://localhost:9000 (le schéma est créé automatiquement par les évolutions Play)
cd backend
$env:Path = "C:\Users\Dell\tools\sbt\bin;" + $env:Path
sbt run

# 3. Frontend sur http://localhost:4200 (les appels /api sont redirigés vers le backend)
cd frontend
npm install
npx ng serve
```

Comptes de démonstration : `demo@wallet.test` / `demo12345` et `marie@wallet.test` / `marie12345`.

Compte administrateur (créé automatiquement au démarrage) : `admin@korapay.test` / `Admin12345`.
Après connexion, un administrateur est redirigé vers l'espace `/admin`.

Test de bout en bout de l'API (backend démarré) :

```powershell
powershell -ExecutionPolicy Bypass -File scripts\test-api.ps1
```

## Fonctionnalités

- **Comptes et portefeuilles** : inscription/connexion (mot de passe BCrypt, jeton JWT de 2 h), jusqu'à 5 portefeuilles par utilisateur en XAF, EUR ou USD.
- **Dépôts et retraits simulés**, **transferts** vers un de ses portefeuilles, un numéro de portefeuille ou l'email d'un autre utilisateur.
- **Référence unique** pour chaque opération : `TX-AAAAMMJJ-XXXXXXXX`, recherchable dans l'historique.
- **Contrôles** avant chaque débit : portefeuille actif, plafond par opération, plafond journalier (retraits + transferts du jour), solde suffisant ; dépôt maximum de 100 000 ; même devise pour un transfert.
- **Cohérence** : les portefeuilles concernés sont verrouillés (`SELECT … FOR UPDATE`, dans l'ordre des identifiants) pendant l'opération, et le solde ne peut pas devenir négatif (contrainte `CHECK`).
- **Traçabilité** : les opérations refusées sont enregistrées avec le statut `FAILED` et leur motif ; chaque action (connexion, création, plafonds, opérations…) est écrite dans `audit_logs` avec l'adresse IP, et dans les logs applicatifs (`[TX]`, `[AUDIT]`).
- **Tableau de bord** : soldes par devise, activité sur 30 jours, flux des 7 derniers jours, dernières opérations.
- **Pop-ups de résultat** : chaque dépôt, retrait ou transfert ouvre une fenêtre de réussite ou d'échec avec la référence (y compris celle de la tentative refusée) ; les autres actions (connexion, création, plafonds, blocage, décisions KYC) affichent une notification.
- **Espace administrateur** (`/admin`, rôle `ADMIN` revérifié en base à chaque requête) :
  - vue d'ensemble de la plateforme : utilisateurs, dossiers KYC en attente, encours par devise, volumes sur 30 jours, activité des 7 derniers jours ;
  - **toutes les transactions de tous les utilisateurs**, avec émetteur, bénéficiaire et initiateur, filtres (référence/nom/email, type, statut, devise, période, utilisateur) et volumes ;
  - utilisateurs et KYC : consultation des pièces d'identité, validation ou refus motivé du dossier ;
  - blocage / déblocage de portefeuilles — un portefeuille bloqué par l'admin ne peut pas être débloqué par son propriétaire ;
  - journal global de toutes les actions, filtrable par action.

## API

| Méthode | Route | Rôle |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | Inscription, connexion (renvoie `token`) |
| GET | `/api/auth/me` | Utilisateur courant |
| GET/POST | `/api/wallets` | Lister / créer un portefeuille |
| GET | `/api/wallets/:id` | Détail |
| PUT | `/api/wallets/:id/limits`, `/api/wallets/:id/status` | Plafonds, blocage (`ACTIVE`/`BLOCKED`) |
| POST | `/api/wallets/:id/deposit`, `/api/wallets/:id/withdraw` | Dépôt, retrait `{ amount, description }` |
| POST | `/api/transfers` | `{ sourceWalletId, targetWalletId \| recipientEmail, amount, description }` |
| GET | `/api/transactions?walletId=&txType=&status=&page=&size=` | Historique paginé |
| GET | `/api/transactions/:reference` | Recherche par référence |
| GET | `/api/dashboard`, `/api/audit` | Tableau de bord, journal d'activité |
| GET | `/api/admin/overview` | Admin : indicateurs de la plateforme |
| GET | `/api/admin/transactions?q=&txType=&status=&currency=&userId=&from=&to=&page=&size=` | Admin : toutes les transactions |
| GET | `/api/admin/users?q=&kyc=&role=`, `/api/admin/users/:id` | Admin : utilisateurs, fiche détaillée |
| PUT | `/api/admin/users/:id/kyc` | Admin : `{ status: VERIFIED \| REJECTED, reason }` |
| GET | `/api/admin/users/:id/kyc/:kind` | Admin : pièce KYC (`front`, `back`, `selfie`) |
| PUT | `/api/admin/wallets/:id/status` | Admin : blocage / déblocage |
| GET | `/api/admin/audit?q=&action=` | Admin : journal global |

Toutes les routes sauf l'inscription et la connexion exigent l'en-tête `Authorization: Bearer <token>` ; les routes `/api/admin/*` renvoient 403 pour un utilisateur standard.
Les erreurs sont renvoyées au format `{ "code": "...", "message": "..." }`, avec `reference` lorsqu'une opération refusée a été tracée.

## Configuration

`backend/conf/application.conf` lit les variables d'environnement `DB_URL`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET` et `APP_SECRET`, ainsi que `ADMIN_EMAIL` et `ADMIN_PASSWORD` pour le compte administrateur initial.
Les plafonds par défaut et le dépôt maximum se règlent dans la section `wallet { … }`.
