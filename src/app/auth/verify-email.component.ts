import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { messageOf } from '../core/errors';
import { val } from './field';

/** Opened from the link in the verification email: verifies and signs in. */
@Component({
  selector: 'app-verify-email',
  imports: [RouterLink],
  template: `
    <main class="auth">
      <form (submit)="resend($event)">
        <h1>Verify email</h1>
        @switch (state()) {
          @case ('working') { <p role="status">Verifying your email address…</p> }
          @case ('failed') {
            <p class="err" role="alert">{{ error() }}</p>
            @if (sent()) {
              <p class="ok" role="status">{{ sent() }}</p>
            } @else {
              <p>Enter your email address to get a new link.</p>
              <label>Email
                <input name="email" type="email" autocomplete="email" required [value]="email()" (input)="email.set(val($event))" />
              </label>
              <button class="btn pri" type="submit" [disabled]="busy()">Send a new link</button>
            }
          }
        }
        <a class="alt" routerLink="/login">Back to log in</a>
      </form>
    </main>
  `,
})
export class VerifyEmailComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly token = inject(ActivatedRoute).snapshot.queryParamMap.get('token');
  protected readonly val = val;
  protected readonly state = signal<'working' | 'failed'>('working');
  protected readonly error = signal('');
  protected readonly email = signal('');
  protected readonly sent = signal('');
  protected readonly busy = signal(false);

  async ngOnInit() {
    if (!this.token) return this.fail('This page needs the link from the verification email.');
    try {
      await this.auth.verifyEmail(this.token);
      await this.router.navigateByUrl('/');
    } catch (err) {
      this.fail(messageOf(err));
    }
  }

  protected async resend(e: Event) {
    e.preventDefault();
    this.busy.set(true);
    try {
      this.sent.set((await this.auth.resendVerification(this.email())).message);
    } catch (err) {
      this.error.set(messageOf(err));
    } finally {
      this.busy.set(false);
    }
  }

  private fail(msg: string) {
    this.error.set(msg);
    this.state.set('failed');
  }
}
