import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { messageOf } from '../core/errors';
import { val } from './field';

@Component({
  selector: 'app-forgot-password',
  imports: [RouterLink],
  template: `
    <main class="auth">
      <form (submit)="submit($event)">
        <h1>Forgot password</h1>
        @if (sent()) {
          <p class="ok" role="status">{{ sent() }} The link works for one hour.</p>
        } @else {
          <p>Enter your account's email address and we'll send you a link to set a new password.</p>
          <label>Email
            <input name="email" type="email" autocomplete="email" required [value]="email()" (input)="email.set(val($event))" />
          </label>
          <div class="err" role="alert">{{ error() }}</div>
          <button class="btn pri" type="submit" [disabled]="busy()">Send reset link</button>
        }
        <a class="alt" routerLink="/login">Back to log in</a>
      </form>
    </main>
  `,
})
export class ForgotPasswordComponent {
  private readonly auth = inject(AuthService);
  protected readonly val = val;
  protected readonly email = signal('');
  protected readonly error = signal('');
  protected readonly sent = signal('');
  protected readonly busy = signal(false);

  protected async submit(e: Event) {
    e.preventDefault();
    this.busy.set(true);
    this.error.set('');
    try {
      this.sent.set((await this.auth.forgotPassword(this.email())).message);
    } catch (err) {
      this.error.set(messageOf(err));
    } finally {
      this.busy.set(false);
    }
  }
}
