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
  // Debugging missions made by players: open to guests, whose repairs are not kept.
  {
    path: 'missions',
    loadComponent: () => import('./missions/missions.component').then((m) => m.MissionsComponent),
    title: 'Player missions · PLC playground',
  },
  {
    path: 'missions/new',
    canActivate: [authGuard],
    loadComponent: () => import('./missions/new-mission.component').then((m) => m.NewMissionComponent),
    title: 'Make a mission · PLC playground',
  },
  {
    path: 'missions/new/:workspaceId',
    canActivate: [authGuard],
    loadComponent: () => import('./missions/make-mission.component').then((m) => m.MakeMissionComponent),
    title: 'Make a mission · PLC playground',
  },
  {
    path: 'missions/:id',
    loadComponent: () => import('./missions/repair-mission.component').then((m) => m.RepairMissionComponent),
    title: 'Debugging mission · PLC playground',
  },
  {
    path: 'skills',
    canActivate: [authGuard],
    loadComponent: () => import('./skills/my-skills.component').then((m) => m.MySkillsComponent),
    title: 'My skills · PLC playground',
  },
  // The page a player shares; open to everyone once they make it public.
  {
    path: 'skills/:username',
    loadComponent: () => import('./skills/public-skills.component').then((m) => m.PublicSkillsComponent),
    title: 'Skills · PLC playground',
  },
  // Open to guests, who are asked to log in before sending one.
  {
    path: 'suggest',
    loadComponent: () => import('./suggestions/suggest.component').then((m) => m.SuggestComponent),
    title: 'Suggest an idea · PLC playground',
  },
  // The server allows only the developer; others see a message.
  {
    path: 'suggestions',
    canActivate: [authGuard],
    loadComponent: () => import('./suggestions/review.component').then((m) => m.ReviewSuggestionsComponent),
    title: 'Review suggestions · PLC playground',
  },
  // Developer only, like the suggestions.
  {
    path: 'statistics',
    canActivate: [authGuard],
    loadComponent: () => import('./stats/stats.component').then((m) => m.StatsComponent),
    title: 'Site statistics · PLC playground',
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
