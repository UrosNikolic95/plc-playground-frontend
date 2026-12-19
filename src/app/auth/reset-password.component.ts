import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { messageOf } from '../core/errors';
import { PASSWORD_MIN, val } from './field';

/** Opened from the link in the password-reset email. */
@Component({
  selector: 'app-reset-password',
  imports: [RouterLink],
  template: `
    <main class="auth">
      <form (submit)="submit($event)">
        <h1>Set a new password</h1>
        @if (!token) {
          <p class="err" role="alert">This page needs the link from the reset email.</p>
          <a class="alt" routerLink="/forgot-password">Ask for a reset link</a>
        } @else {
          <p>Choose a new password. You'll be signed out everywhere else.</p>
          <label>New password
            <input name="password" type="password" autocomplete="new-password" required [attr.minlength]="min"
                   [value]="password()" (input)="password.set(val($event))" />
            <small>At least {{ min }} characters.</small>
          </label>
          <label>Repeat new password
            <input name="confirm" type="password" autocomplete="new-password" required
                   [value]="confirm()" (input)="confirm.set(val($event))" />
          </label>
          <div class="err" role="alert">{{ error() }}</div>
          <button class="btn pri" type="submit" [disabled]="busy()">Save password and log in</button>
          @if (expired()) { <a class="alt" routerLink="/forgot-password">Ask for a new link</a> }
        }
      </form>
    </main>
  `,
})
export class ResetPasswordComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token');
  protected readonly val = val;
  protected readonly min = PASSWORD_MIN;
  protected readonly password = signal('');
  protected readonly confirm = signal('');
  protected readonly error = signal('');
  protected readonly expired = signal(false);
  protected readonly busy = signal(false);

  protected async submit(e: Event) {
    e.preventDefault();
    if (this.password() !== this.confirm()) return this.error.set('The two passwords are different.');
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.resetPassword(this.token!, this.password());
      await this.router.navigateByUrl('/');
    } catch (err) {
      this.error.set(messageOf(err));
      this.expired.set(true);
    } finally {
      this.busy.set(false);
    }
  }
}
