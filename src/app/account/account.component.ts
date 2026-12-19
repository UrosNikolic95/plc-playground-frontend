import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PASSWORD_MIN, val } from '../auth/field';
import { AuthService } from '../core/auth.service';
import { messageOf } from '../core/errors';

@Component({
  selector: 'app-account',
  imports: [RouterLink],
  template: `
    <main class="auth">
      <form (submit)="submit($event)">
        <h1>Account</h1>
        <p><b>{{ auth.user()?.username }}</b> · {{ auth.user()?.email }}</p>
        <h2>Change password</h2>
        <label>Current password
          <input name="current" type="password" autocomplete="current-password" required
                 [value]="current()" (input)="current.set(val($event))" />
        </label>
        <label>New password
          <input name="password" type="password" autocomplete="new-password" required [attr.minlength]="min"
                 [value]="password()" (input)="password.set(val($event))" />
          <small>At least {{ min }} characters. Other devices will be signed out.</small>
        </label>
        <label>Repeat new password
          <input name="confirm" type="password" autocomplete="new-password" required
                 [value]="confirm()" (input)="confirm.set(val($event))" />
        </label>
        <div class="err" role="alert">{{ error() }}</div>
        @if (done()) { <p class="ok" role="status">Password changed.</p> }
        <button class="btn pri" type="submit" [disabled]="busy()">Change password</button>
        <a class="alt" routerLink="/">Back to the cabinet</a>
      </form>
    </main>
  `,
})
export class AccountComponent {
  protected readonly auth = inject(AuthService);
  protected readonly val = val;
  protected readonly min = PASSWORD_MIN;
  protected readonly current = signal('');
  protected readonly password = signal('');
  protected readonly confirm = signal('');
  protected readonly error = signal('');
  protected readonly done = signal(false);
  protected readonly busy = signal(false);

  protected async submit(e: Event) {
    e.preventDefault();
    this.done.set(false);
    if (this.password() !== this.confirm()) return this.error.set('The two new passwords are different.');
    this.busy.set(true);
    this.error.set('');
    try {
      await this.auth.changePassword(this.current(), this.password());
      this.current.set('');
      this.password.set('');
      this.confirm.set('');
      this.done.set(true);
    } catch (err) {
      this.error.set(messageOf(err));
    } finally {
      this.busy.set(false);
    }
  }
}
