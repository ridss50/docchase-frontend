import { expect, test } from '@playwright/test';
import { PASSWORD, call, countMail, isoIn, linkIn, mail, pdf, register, unique } from './helpers';

test('mandatory acceptance workflow through the browser', async ({ page, browser, request }) => {
  test.setTimeout(240_000);
  const clientEmail = `${unique('client')}@e2e.example`; const accountantEmail = `${unique('acc')}@e2e.example`; const company = unique('Acme');

  await test.step('the owner sets up a team and signs in', async () => {
    const { email } = await register(page, 'Acceptance Firm');
    await call(page, 'POST', '/team/invitations', { email: accountantEmail, fullName: 'Alex Accountant', role: 'accountant' });
    await page.getByRole('button', { name: 'Finish later' }).click(); await page.getByRole('button', { name: 'Your account' }).click(); await page.getByRole('menuitem', { name: 'Sign out' }).click(); await page.waitForURL('**/login**');
    await page.getByLabel('Work email').fill(email); await page.getByLabel('Password').fill(PASSWORD); await page.getByRole('button', { name: 'Sign in' }).click(); await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  });
  const accountantContext = await browser.newContext(); const accountant = await accountantContext.newPage();
  await accountant.goto(linkIn(await mail(request, accountantEmail, /Join Acceptance Firm/))); await accountant.getByLabel('Choose a password').fill(PASSWORD); await accountant.getByRole('button', { name: 'Join workspace' }).click(); await expect(accountant.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  await test.step('creates a client and assigns the accountant', async () => {
    await page.goto('/clients?new=1'); const sheet = page.getByRole('dialog'); await sheet.getByLabel('Company name').fill(company); await sheet.getByLabel('Contact person').fill('Casey Client'); await sheet.getByLabel('Email').fill(clientEmail);
    await sheet.getByRole('combobox', { name: 'Assigned accountant' }).click(); await page.getByRole('option', { name: /Alex Accountant/ }).click(); await sheet.getByRole('button', { name: 'Add client' }).click(); await expect(page.getByRole('heading', { name: company })).toBeVisible();
  });
  await test.step('sends the monthly bookkeeping template', async () => {
    await page.getByRole('link', { name: 'New request' }).click(); await page.getByRole('button', { name: 'Continue' }).click(); await page.getByRole('combobox', { name: 'Template' }).click(); await page.getByRole('option', { name: /Monthly Bookkeeping/ }).click();
    await expect(page.getByLabel('Document name').first()).toHaveValue('Bank Statement'); for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Continue' }).click(); await expect(page.getByText('11 documents, 10 required')).toBeVisible(); await page.getByRole('button', { name: 'Send request' }).click(); await page.waitForURL(/\/requests\/[0-9a-f-]{36}$/);
  });
  const requestId = page.url().split('/').pop()!; await call(page, 'POST', `/requests/${requestId}/extend`, { dueDate: isoIn(10) });

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } }); const portal = await phone.newPage();
  await test.step('the client opens the emailed link and uploads 7 of 10', async () => {
    const link = linkIn(await mail(request, clientEmail, /Documents needed/)); await portal.goto(link); await portal.waitForURL('**/portal/documents'); expect(portal.url()).not.toContain(link.split('/').pop()!);
    await expect(portal.getByRole('heading', { name: /Monthly Bookkeeping/ })).toBeVisible();
  });
  const names = ['Bank Statement', 'Credit Card Statement', 'Loan Statement', 'Sales Invoices', 'Purchase Invoices', 'Expense Receipts', 'Petty Cash Log', 'Payroll Report', 'Tax Payment Receipts', 'Sales Tax Summary'];
  const put = async (list: string[]): Promise<void> => { for (const n of list) { await portal.getByLabel(`Upload ${n}`, { exact: true }).setInputFiles(pdf(n)); await expect(portal.locator('li', { has: portal.getByRole('heading', { name: n, exact: true }) }).getByText('Ready to submit')).toBeVisible(); } };
  await put(names.slice(0, 7)); await expect(portal.getByRole('progressbar', { name: 'Your progress' })).toHaveAttribute('aria-valuenow', '70');
  await page.goto('/dashboard'); await expect(page.getByRole('progressbar', { name: `${company} progress` })).toHaveAttribute('aria-valuenow', '70');

  await test.step('the reminder names only the 3 missing documents', async () => {
    await call(page, 'POST', '/dev/simulate', { job: 'reminders', asOf: isoIn(7) }); const m = await mail(request, clientEmail, /Pending documents/);
    expect(m.Text.match(/^\s*•.*$/gm)?.map((l) => l.replace('•', '').trim())).toEqual(names.slice(7));
  });
  await put(names.slice(7)); await portal.getByRole('button', { name: 'Submit for review' }).click(); await expect(portal.getByRole('heading', { name: 'Thank you, your documents are in' })).toBeVisible(); await mail(request, clientEmail, /We received your documents/);

  await test.step('the accountant approves 9 and rejects 1', async () => {
    await accountant.goto('/review'); await expect(accountant.getByText('1–10 of 10')).toBeVisible(); await accountant.getByRole('button', { name: 'Start reviewing' }).click();
    for (let i = 0; i < 9; i++) { await expect(accountant.locator('canvas')).toBeVisible(); const url = accountant.url(); await accountant.getByRole('button', { name: 'Approve and open next' }).click(); await accountant.waitForURL((u) => u.href !== url); }
    await accountant.getByRole('button', { name: 'Reject', exact: true }).click(); await accountant.getByLabel('Reason').selectOption('incorrect_month'); await accountant.getByLabel(/Instructions for the client/).fill('Please send the right month.'); await accountant.getByRole('button', { name: 'Reject document' }).click(); await expect(accountant.getByText('Nothing to review')).toBeVisible();
  });
  await test.step('the client replaces the rejected document', async () => {
    await portal.goto(linkIn(await mail(request, clientEmail, /Action needed/))); await expect(portal.getByText('Please send the right month.')).toBeVisible(); const chooser = portal.waitForEvent('filechooser'); await portal.getByRole('button', { name: 'Replace' }).click(); await (await chooser).setFiles(pdf('Corrected')); await expect(portal.getByText('Being reviewed')).toBeVisible();
  });
  await test.step('approval of the replacement completes the request', async () => {
    await accountant.goto('/review'); await accountant.getByRole('button', { name: 'Start reviewing' }).click(); await expect(accountant.getByText('Version 2 (latest)')).toBeVisible(); await accountant.getByRole('button', { name: /Version 1/ }).click(); await expect(accountant.getByText('You are looking at an older version')).toBeVisible(); await accountant.getByRole('button', { name: 'Approve', exact: true }).click(); await expect(accountant.getByText(/The request is complete/)).toBeVisible();
  });
  await page.goto(`/requests/${requestId}`); await expect(page.getByText('Completed', { exact: true }).first()).toBeVisible(); await expect(page.getByRole('progressbar', { name: 'Approval progress' })).toHaveAttribute('aria-valuenow', '100');
  const before = await countMail(request, clientEmail, /Pending|Overdue/); await call(page, 'POST', '/dev/simulate', { job: 'reminders', asOf: isoIn(40) }); expect(await countMail(request, clientEmail, /Pending|Overdue/)).toBe(before);
  await page.getByRole('tab', { name: 'Activity' }).click(); for (const t of [/^Sent /, /^Opened /, /^Submitted 10 documents/, /^Rejected /, /^Uploaded version 2 of/, /^Completed /]) await expect(page.getByText(t).first()).toBeVisible();
  await page.goto('/dashboard'); await expect(page.getByRole('link', { name: /Completed requests\s*1/ })).toBeVisible(); await page.goto('/reports'); await expect(page.getByRole('row', { name: new RegExp(`${company}.*100%`) })).toBeVisible();
});
