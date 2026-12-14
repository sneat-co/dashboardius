import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { SneatSignInElement } from '@sneat/auth-ui/web-component';

import { AuthDialogComponent } from './auth-dialog.component';
import { AuthService } from './auth.service';

vi.mock('@sneat/auth-ui/web-component', () => ({ defineSneatSignIn: vi.fn() }));

it('defers a programmatic close while an email attempt owns the form', async () => {
  let rejectRequest!: (error: Error) => void;
  const request = new Promise<void>((_resolve, reject) => {
    rejectRequest = reject;
  });
  TestBed.configureTestingModule({
    providers: [
      {
        provide: AuthService,
        useValue: { error: signal(null), signInWithEmail: () => request },
      },
    ],
  });
  const fixture = TestBed.createComponent(AuthDialogComponent);
  fixture.componentRef.setInput('open', true);
  fixture.componentRef.setInput('intent', 'sign-in');
  fixture.detectChanges();

  const root = fixture.nativeElement as HTMLElement;
  const form: SneatSignInElement = root.querySelector('sneat-sign-in')!;
  const attempt = form.actions!.signInWithEmail!(
    'someone@example.invalid',
    'fixture-password',
    new AbortController().signal,
  );

  fixture.componentRef.setInput('open', false);
  fixture.detectChanges();
  expect(root.querySelector('sneat-sign-in')).toBe(form);

  rejectRequest(new Error('Fixture rejection'));
  await expect(attempt).rejects.toThrow('Fixture rejection');
  fixture.detectChanges();
  expect(root.querySelector('sneat-sign-in')).toBeNull();
});
