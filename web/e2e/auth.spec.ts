import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  // Any auth request from these UI tests stays in the test browser.
  await page.route('https://identitytoolkit.googleapis.com/**', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Dashboardius' })).toBeVisible();
});

test('the header offers sign-in once the auth state is known', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('sneat-sign-in')).toHaveCount(0);
});

test('"Add me" opens sign-up and "Sign me in" opens sign-in', async ({ page }) => {
  await page.getByRole('button', { name: 'Add me' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Join the sample size');
  await expect(dialog.getByRole('button', { name: 'Continue with Google' })).toBeVisible();
  await expect(dialog.getByLabel('Name (optional)')).toBeVisible();
  await expect(dialog.getByLabel('Password')).toHaveAttribute('autocomplete', 'new-password');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Sign me in' }).click();
  await expect(dialog).toContainText('Welcome back');
  await expect(dialog.getByLabel('Name (optional)')).toBeHidden();
  await expect(dialog.getByLabel('Password')).toHaveAttribute('autocomplete', 'current-password');
});

test('sign-up validates credentials before calling Firebase', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('accounts:signUp')) calls.push(request.url());
  });

  await page.getByRole('button', { name: 'Add me' }).click();
  const dialog = page.getByRole('dialog');
  const submit = dialog.getByRole('button', { name: 'Create account', exact: true });
  const email = dialog.getByLabel('Email');
  const password = dialog.getByLabel('Password');

  await submit.click();
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toBeFocused();
  await email.fill('someone@example.invalid');
  await password.fill('12345');
  await submit.click();
  await expect(password).toHaveAttribute('aria-invalid', 'true');
  await expect(password).toBeFocused();
  expect(calls).toHaveLength(0);
});

test('sign-in, sign-up and password recovery keep the entered address', async ({ page }) => {
  await page.getByRole('button', { name: 'Sign in' }).click();
  const dialog = page.getByRole('dialog');
  const email = dialog.getByLabel('Email');
  await email.fill('someone@example.invalid');

  await dialog.getByRole('button', { name: 'Create an account', exact: true }).click();
  await expect(dialog.getByLabel('Name (optional)')).toBeVisible();
  await expect(email).toHaveValue('someone@example.invalid');

  await dialog.getByRole('button', { name: 'Back to sign in', exact: true }).click();
  await expect(dialog.getByLabel('Name (optional)')).toBeHidden();
  await expect(email).toHaveValue('someone@example.invalid');

  await dialog.getByRole('button', { name: 'Forgot password?', exact: true }).click();
  await expect(dialog.getByLabel('Password')).toBeHidden();
  await expect(email).toHaveValue('someone@example.invalid');
});

test('Escape dismisses sign-in and returns keyboard focus to the board action', async ({
  page,
}) => {
  const opener = page.getByRole('button', { name: 'Add me' });
  await opener.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Continue with Google' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Close sign-in' })).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Back to sign in' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Close sign-in' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Continue with Google' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Product pulse' })).toBeVisible();
});

test('email sign-up sends the optional name and dismisses sign-in on success', async ({ page }) => {
  const localId = 'fixture-dashboardius-user';
  const email = 'someone@example.invalid';
  const displayName = 'Sample Operator';
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const idToken = `${encode({ alg: 'none' })}.${encode({
    sub: localId,
    iat: now,
    exp: now + 3600,
    firebase: { sign_in_provider: 'password' },
  })}.fixture`;
  let profileName: string | undefined;
  await page.route('https://identitytoolkit.googleapis.com/**', async (route) => {
    const operation = new URL(route.request().url()).pathname;
    if (operation.endsWith('/accounts:signUp')) {
      await route.fulfill({
        json: { localId, email, idToken, refreshToken: 'fixture', expiresIn: '3600' },
      });
    } else if (operation.endsWith('/accounts:update')) {
      profileName = route.request().postDataJSON().displayName;
      await route.fulfill({ json: { localId, email, displayName: profileName } });
    } else if (operation.endsWith('/accounts:lookup')) {
      await route.fulfill({ json: { users: [{ localId, email, displayName: profileName }] } });
    } else {
      await route.abort();
    }
  });

  await page.getByRole('button', { name: 'Add me' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Email address').fill(email);
  await dialog.getByLabel('Password').fill('fixture-password');
  await dialog.getByLabel('Name (optional)').fill(displayName);
  await dialog.getByRole('button', { name: 'Create account', exact: true }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible();
  expect(profileName).toBe(displayName);
});
