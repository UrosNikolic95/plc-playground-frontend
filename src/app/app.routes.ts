import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';

export const routes: Routes = [
  // Open to guests too; only a logged-in player's work is saved.
  {
    path: '',
    loadComponent: () => import('./game/game.component').then((m) => m.GameComponent),
    title: 'PLC playground',
  },
  {
    path: 'account',
    canActivate: [authGuard],
    loadComponent: () => import('./account/account.component').then((m) => m.AccountComponent),
    title: 'Account · PLC playground',
  },
  {
    path: 'rankings',
    loadComponent: () => import('./rankings/rankings.component').then((m) => m.RankingsComponent),
    title: 'Rankings · PLC playground',
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./auth/login.component').then((m) => m.LoginComponent),
    title: 'Log in · PLC playground',
  },
  {
    path: 'forgot-password',
    canActivate: [guestGuard],
    loadComponent: () => import('./auth/forgot-password.component').then((m) => m.ForgotPasswordComponent),
    title: 'Forgot password · PLC playground',
  },
  // Reached from emailed links, so they open whether or not someone is logged in.
  {
    path: 'reset-password',
    loadComponent: () => import('./auth/reset-password.component').then((m) => m.ResetPasswordComponent),
    title: 'New password · PLC playground',
  },
  {
    path: 'verify-email',
    loadComponent: () => import('./auth/verify-email.component').then((m) => m.VerifyEmailComponent),
    title: 'Verify email · PLC playground',
  },
  { path: '**', redirectTo: '' },
];
