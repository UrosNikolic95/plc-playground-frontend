import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-login',
  template: `
    <main class="auth">
      <form (submit)="submit($event)">
        <h1>PLC playground</h1>
        <p>
          {{ mode() === 'login' ? 'Log in to carry on with your cabinets.' : 'Create an account; your builds are saved to it.' }}
        </p>
        <label>Username
          <input name="username" autocomplete="username" required minlength="3" maxlength="40"
                 [value]="username()" (input)="username.set(val($event))" />
        </label>
        <label>Password
          <input name="password" type="password" required minlength="6"
                 [attr.autocomplete]="mode() === 'login' ? 'current-password' : 'new-password'"
                 [value]="password()" (input)="password.set(val($event))" />
        </label>
        <div class="err" role="alert">{{ error() }}</div>
        <button class="btn pri" type="submit" [disabled]="busy()">
          {{ mode() === 'login' ? 'Log in' : 'Create account' }}
        </button>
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

  protected readonly mode = signal<'login' | 'register'>('login');
  protected readonly username = signal('');
  protected readonly password = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);

  protected val(e: Event) {
    return (e.target as HTMLInputElement).value;
  }

  protected toggle() {
    this.mode.update((m) => (m === 'login' ? 'register' : 'login'));
    this.error.set('');
  }

  protected async submit(e: Event) {
    e.preventDefault();
    this.busy.set(true);
    this.error.set('');
    try {
      if (this.mode() === 'login') await this.auth.login(this.username(), this.password());
      else await this.auth.register(this.username(), this.password());
      await this.router.navigateByUrl('/');
    } catch (err) {
      this.error.set(messageOf(err));
    } finally {
      this.busy.set(false);
    }
  }
}

function messageOf(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Could not reach the server.';
    const m = (err.error as { message?: string | string[] } | null)?.message;
    if (Array.isArray(m)) return m.join('. ');
    if (m) return m;
  }
  return 'Something went wrong. Try again.';
}
