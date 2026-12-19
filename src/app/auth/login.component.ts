import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { apiError, messageOf } from '../core/errors';
import { PASSWORD_MIN, val } from './field';

@Component({
  selector: 'app-login',
  imports: [RouterLink],
  template: `
    <main class="auth">
      <form (submit)="submit($event)">
        <h1>PLC playground</h1>
        @if (notice()) {
          <p class="ok" role="status">{{ notice() }}</p>
        } @else {
          <p>{{ mode() === 'login' ? 'Log in to carry on with your cabinets.' : 'Create an account; your builds are saved to it.' }}</p>
        }
        @if (mode() === 'login') {
          <label>Username or email
            <input name="login" autocomplete="username" required [value]="login()" (input)="login.set(val($event))" />
          </label>
        } @else {
          <label>Username
            <input name="username" autocomplete="username" required minlength="3" maxlength="40"
                   [value]="login()" (input)="login.set(val($event))" />
          </label>
          <label>Email
            <input name="email" type="email" autocomplete="email" required [value]="email()" (input)="email.set(val($event))" />
          </label>
        }
        <label>Password
          <input name="password" type="password" required [attr.minlength]="mode() === 'register' ? min : null"
                 [attr.autocomplete]="mode() === 'login' ? 'current-password' : 'new-password'"
                 [value]="password()" (input)="password.set(val($event))" />
          @if (mode() === 'register') { <small>At least {{ min }} characters.</small> }
        </label>
        <div class="err" role="alert">{{ error() }}</div>
        @if (unverifiedEmail()) {
          <button class="alt" type="button" (click)="resend()" [disabled]="busy()">Send the verification email again</button>
        }
        <button class="btn pri" type="submit" [disabled]="busy()">
          {{ mode() === 'login' ? 'Log in' : 'Create account' }}
        </button>
        @if (mode() === 'login') {
          <a class="alt" routerLink="/forgot-password">Forgot your password?</a>
        }
        <button class="alt" type="button" (click)="toggle()">
          {{ mode() === 'login' ? 'New here? Create an account' : 'Have an account? Log in' }}
        </button>
      </form>
    </main>
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly val = val;
  protected readonly min = PASSWORD_MIN;
  protected readonly mode = signal<'login' | 'register'>('login');
  protected readonly login = signal('');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly busy = signal(false);
  /** Set when login was refused because the address is not verified yet. */
  protected readonly unverifiedEmail = signal<string | null>(null);

  protected toggle() {
    this.mode.update((m) => (m === 'login' ? 'register' : 'login'));
    this.error.set('');
    this.notice.set('');
    this.unverifiedEmail.set(null);
  }

  protected async submit(e: Event) {
    e.preventDefault();
    this.busy.set(true);
    this.error.set('');
    this.notice.set('');
    this.unverifiedEmail.set(null);
    try {
      if (this.mode() === 'login') {
        await this.auth.login(this.login(), this.password());
        await this.router.navigateByUrl('/');
      } else {
        const r = await this.auth.register(this.login(), this.email(), this.password());
        this.mode.set('login');
        this.password.set('');
        this.notice.set(r.message + ' Then log in here.');
      }
    } catch (err) {
      const body = apiError(err);
      if (body.code === 'EMAIL_NOT_VERIFIED') this.unverifiedEmail.set(body.email ?? null);
      this.error.set(messageOf(err));
    } finally {
      this.busy.set(false);
    }
  }

  protected async resend() {
    const email = this.unverifiedEmail();
    if (!email) return;
    this.busy.set(true);
    try {
      this.notice.set((await this.auth.resendVerification(email)).message);
      this.error.set('');
      this.unverifiedEmail.set(null);
    } catch (err) {
      this.error.set(messageOf(err));
    } finally {
      this.busy.set(false);
    }
  }
}
