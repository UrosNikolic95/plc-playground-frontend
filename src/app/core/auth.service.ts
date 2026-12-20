import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { MessageResponse, PublicUser, Session } from './api.types';

const TOKEN_KEY = 'plc-playground-token';
const USER_KEY = 'plc-playground-user';

function read<T>(key: string): T | null {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly tokenSig = signal<string | null>(read<string>(TOKEN_KEY));
  readonly user = signal<PublicUser | null>(read<PublicUser>(USER_KEY));
  readonly loggedIn = computed(() => !!this.tokenSig());

  token() {
    return this.tokenSig();
  }

  /** `login` is the username or the email address. */
  async login(login: string, password: string) {
    this.store(await this.post<Session>('login', { login, password }));
  }

  /** Creates an unverified account; the player must follow the emailed link before logging in. */
  register(username: string, email: string, password: string) {
    return this.post<MessageResponse>('register', { username, email, password });
  }

  async verifyEmail(token: string) {
    this.store(await this.post<Session>('verify-email', { token }));
  }

  resendVerification(email: string) {
    return this.post<MessageResponse>('resend-verification', { email });
  }

  forgotPassword(email: string) {
    return this.post<MessageResponse>('forgot-password', { email });
  }

  /** Sets the new password from an emailed link and signs in. */
  async resetPassword(token: string, password: string) {
    this.store(await this.post<Session>('reset-password', { token, password }));
  }

  /** Other sessions are signed out by the server; this one gets a fresh token. */
  async changePassword(currentPassword: string, newPassword: string) {
    this.store(await this.post<Session>('change-password', { currentPassword, newPassword }));
  }

  logout() {
    this.tokenSig.set(null);
    this.user.set(null);
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch {
      /* storage unavailable */
    }
    void this.router.navigateByUrl('/login');
  }

  /** Keeps the stored user in step with the server's (e.g. after /users/me). */
  setUser(user: PublicUser) {
    if (!this.loggedIn()) return;
    this.user.set(user);
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch {
      /* storage unavailable */
    }
  }

  private post<T>(path: string, body: unknown) {
    return firstValueFrom(this.http.post<T>(`/api/auth/${path}`, body));
  }

  private store(s: Session) {
    this.tokenSig.set(s.accessToken);
    this.user.set(s.user);
    try {
      localStorage.setItem(TOKEN_KEY, JSON.stringify(s.accessToken));
      localStorage.setItem(USER_KEY, JSON.stringify(s.user));
    } catch {
      /* storage unavailable: the session lasts until reload */
    }
  }
}
