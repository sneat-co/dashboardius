import {
  ChangeDetectionStrategy,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  inject,
  input,
  model,
  output,
  viewChild,
} from '@angular/core';
import {
  defineSneatSignIn,
  type SneatSignInActions,
  type SneatSignInElement,
} from '@sneat/auth-ui/web-component';
import { Dialog } from 'primeng/dialog';

import { AuthService } from './auth.service';

export type AuthIntent = 'sign-up' | 'sign-in';

@Component({
  selector: 'db-auth-dialog',
  standalone: true,
  imports: [Dialog],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p-dialog
      [visible]="open()"
      (visibleChange)="open.set($event)"
      (onShow)="focusSignIn()"
      (onHide)="closed.emit()"
      (keydown.shift.tab)="wrapFocusFromClose($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [dismissableMask]="true"
      [closeAriaLabel]="closeLabel"
      [style]="{ width: 'min(94vw, 400px)' }"
      [header]="intent() === 'sign-up' ? 'Join the sample size' : 'Welcome back'"
    >
      <p class="lede">Use your Sneat account with Dashboardius.</p>

      @if (open()) {
        <sneat-sign-in
          #signIn
          providers="google.com"
          email
          [attr.initial-mode]="intent()"
          [actions]="actions"
          [providerLabels]="providerLabels"
        >
          <label slot="signup-note" class="name-field">
            <span>Name <span class="optional">(optional)</span></span>
            <input #displayName type="text" name="name" autocomplete="name" />
          </label>
        </sneat-sign-in>
      }

      @if (auth.error(); as error) {
        <p class="error" role="alert">{{ error }}</p>
      }
    </p-dialog>
  `,
  styles: `
    .lede {
      margin: 0 0 14px;
      color: var(--ink-muted);
      font-size: 0.85rem;
    }

    sneat-sign-in {
      --sneat-sign-in-accent: var(--brand);
      --sneat-sign-in-accent-text: var(--brand-ink);
      --sneat-sign-in-surface: var(--card);
      --sneat-sign-in-border: var(--control-border);
      --sneat-sign-in-muted: var(--ink-muted);
      --sneat-sign-in-radius: var(--radius-control);
    }

    .name-field {
      display: grid;
      gap: 0.55rem;
    }

    .optional {
      color: var(--ink-muted);
      font-size: 0.85em;
    }

    .name-field input {
      box-sizing: border-box;
      width: 100%;
      min-height: 2.75rem;
      padding: 0.5rem 0.75rem;
      border: 1px solid var(--control-border);
      border-radius: var(--radius-control);
      background: var(--card);
      color: inherit;
      font: inherit;
    }

    .error {
      font-size: 0.85rem;
      margin-block: 0.65rem 0;
    }
  `,
})
export class AuthDialogComponent {
  readonly open = model.required<boolean>();
  readonly intent = input.required<AuthIntent>();
  readonly closed = output<void>();

  protected readonly auth = inject(AuthService);
  protected readonly closeLabel = 'Close sign-in';
  protected readonly providerLabels = { 'google.com': 'Continue with Google' };
  private readonly signIn = viewChild<ElementRef<SneatSignInElement>>('signIn');
  private readonly displayName = viewChild<ElementRef<HTMLInputElement>>('displayName');

  protected readonly actions: SneatSignInActions = {
    signInWithProvider: () => this.auth.signInWithGoogle(),
    signInWithEmail: (email, password, signal) =>
      this.closeAfter(this.auth.signInWithEmail(email, password), signal),
    signUpWithEmail: (email, password, signal) =>
      this.closeAfter(
        this.auth.signUpWithEmail(email, password, this.displayName()?.nativeElement.value),
        signal,
      ),
    resetPassword: (email) => this.auth.sendResetEmail(email),
  };

  constructor() {
    defineSneatSignIn();
  }

  protected focusSignIn(): void {
    this.signIn()?.nativeElement.focus();
  }

  protected wrapFocusFromClose(event: Event): void {
    if (
      !(event.target instanceof HTMLButtonElement) ||
      event.target.getAttribute('aria-label') !== this.closeLabel
    )
      return;

    // PrimeNG's reverse traversal only looks in the light DOM. The widget's
    // mode and recovery buttons are the last controls in the dialog.
    const buttons = this.signIn()?.nativeElement.shadowRoot?.querySelectorAll<HTMLButtonElement>(
      'button[part~="text-button"]:not([disabled])',
    );
    const last = buttons?.item(buttons.length - 1);
    if (last) {
      event.preventDefault();
      last.focus();
    }
  }

  private async closeAfter(attempt: Promise<void>, signal: AbortSignal): Promise<void> {
    await attempt;
    if (!signal.aborted) this.open.set(false);
  }
}
