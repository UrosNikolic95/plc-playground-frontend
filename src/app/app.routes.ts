import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';

export const routes: Routes = [
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./game/game.component').then((m) => m.GameComponent),
    title: 'PLC playground',
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./login/login.component').then((m) => m.LoginComponent),
    title: 'Log in · PLC playground',
  },
  { path: '**', redirectTo: '' },
];
