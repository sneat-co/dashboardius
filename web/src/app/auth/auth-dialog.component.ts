import {
  ChangeDetectionStrategy,
  Component,
  computed,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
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
      [visible]="visible()"
      (visibleChange)="setDialogOpen($event)"
      (onShow)="focusSignIn()"
      (onHide)="closed.emit()"
      (keydown.shift.tab)="wrapFocusFromClose($event)"
      (document:keydown.escape)="closeFromKeyboard($event)"
      [modal]="true"
      [draggable]="false"
      [resizable]="false"
      [closeOnEscape]="false"
      [closable]="!pending()"
      [dismissableMask]="!pending()"
      [closeAriaLabel]="closeLabel"
      [style]="{ width: 'min(94vw, 400px)' }"
      header="Your Dashboardius account"
    >
      <p class="lede">Use your Sneat account with Dashboardius.</p>

      @if (visible()) {
        <sneat-sign-in
          #signIn
          providers="google.com"
          email
          [attr.initial-mode]="intent()"
          [actions]="actions"
          [providerLabels]="providerLabels"
        >
          <label slot="signup-note" class="name-field" [attr.inert]="pending() ? '' : null">
            <span>Name <span class="optional">(optional)</span></span>
            <input #displayName type="text" name="name" autocomplete="name" />
          </label>
        </sneat-sign-in>
      }

      @if (showRecovery()) {
        <p class="lede">Still waiting. Reloading the page will discard unsaved board edits.</p>
        <button type="button" class="reload" (click)="reload()">Reload page</button>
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

    .reload {
      color: var(--brand);
      background: var(--card);
      border: 1px solid var(--control-border);
      border-radius: var(--radius-control);
      font: inherit;
      padding: 0.5rem 0.75rem;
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
  protected readonly pending = signal(false);
  protected readonly showRecovery = signal(false);
  protected readonly visible = computed(() => this.open() || this.pending());
  private readonly signIn = viewChild<ElementRef<SneatSignInElement>>('signIn');
  private readonly displayName = viewChild<ElementRef<HTMLInputElement>>('displayName');

  protected readonly actions: SneatSignInActions = {
    signInWithProvider: (_provider, signal) =>
      this.runAttempt(() => this.auth.signInWithGoogle(signal), signal),
    signInWithEmail: (email, password, signal) =>
      this.runAttempt(() => this.auth.signInWithEmail(email, password, signal), signal, true),
    signUpWithEmail: (email, password, signal) =>
      this.runAttempt(
        () =>
          this.auth.signUpWithEmail(
            email,
            password,
            this.displayName()?.nativeElement.value,
            signal,
          ),
        signal,
        true,
      ),
    resetPassword: (email, signal) =>
      this.runAttempt(() => this.auth.sendResetEmail(email, signal), signal),
  };

  constructor() {
    defineSneatSignIn();
  }

  protected setDialogOpen(open: boolean): void {
    if (open || !this.pending()) this.open.set(open);
  }

  protected closeFromKeyboard(event: Event): void {
    if (!this.visible()) return;
    event.preventDefault();
    event.stopPropagation();
    this.setDialogOpen(false);
  }

  protected reload(): void {
    window.location.reload();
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

  private async runAttempt(
    action: () => Promise<void>,
    signal: AbortSignal,
    closeOnSuccess = false,
  ): Promise<void> {
    this.pending.set(true);
    // Firebase redirect stays pending through navigation, and the SDK cannot
    // cancel an outstanding identity request. A stalled request still has an
    // explicit way out without presenting reload as cancellation.
    const recovery = setTimeout(() => this.showRecovery.set(true), 65_000);
    try {
      await action();
      if (closeOnSuccess && !signal.aborted) this.open.set(false);
    } finally {
      clearTimeout(recovery);
      this.showRecovery.set(false);
      this.pending.set(false);
    }
  }
}
