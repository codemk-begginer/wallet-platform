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

Toutes les routes sauf l'inscription et la connexion exigent l'en-tête `Authorization: Bearer <token>`.
Les erreurs sont renvoyées au format `{ "code": "...", "message": "..." }`.

## Configuration

`backend/conf/application.conf` lit les variables d'environnement `DB_URL`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET` et `APP_SECRET`.
Les plafonds par défaut et le dépôt maximum se règlent dans la section `wallet { … }`.
