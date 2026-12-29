import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/auth.guard';
import { ShellComponent } from './layout/shell.component';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./pages/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./pages/auth/register.component').then((m) => m.RegisterComponent),
  },
  {
    path: 'app',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () => import('./pages/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'wallets',
        loadComponent: () => import('./pages/wallets/wallets.component').then((m) => m.WalletsComponent),
      },
      {
        path: 'wallets/:id',
        loadComponent: () =>
          import('./pages/wallets/wallet-detail.component').then((m) => m.WalletDetailComponent),
      },
      {
        path: 'transfer',
        loadComponent: () => import('./pages/transfer/transfer.component').then((m) => m.TransferComponent),
      },
      {
        path: 'transactions',
        loadComponent: () =>
          import('./pages/transactions/transactions.component').then((m) => m.TransactionsComponent),
      },
      {
        path: 'audit',
        loadComponent: () => import('./pages/audit/audit.component').then((m) => m.AuditComponent),
      },
    ],
  },
  {
    path: 'admin',
    component: ShellComponent,
    canActivate: [adminGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () => import('./pages/admin/admin-dashboard.component').then((m) => m.AdminDashboardComponent),
      },
      {
        path: 'transactions',
        loadComponent: () =>
          import('./pages/admin/admin-transactions.component').then((m) => m.AdminTransactionsComponent),
      },
      {
        path: 'users',
        loadComponent: () => import('./pages/admin/admin-users.component').then((m) => m.AdminUsersComponent),
      },
      {
        path: 'users/:id',
        loadComponent: () =>
          import('./pages/admin/admin-user-detail.component').then((m) => m.AdminUserDetailComponent),
      },
      {
        path: 'audit',
        loadComponent: () => import('./pages/admin/admin-audit.component').then((m) => m.AdminAuditComponent),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
