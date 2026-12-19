import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PublicUser, Session } from './api.types';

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

  async login(username: string, password: string) {
    this.store(await firstValueFrom(this.http.post<Session>('/api/auth/login', { username, password })));
  }

  async register(username: string, password: string) {
    this.store(await firstValueFrom(this.http.post<Session>('/api/auth/register', { username, password })));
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
