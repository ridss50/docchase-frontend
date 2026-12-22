import { expect, test } from '@playwright/test';
import { call, isoIn, linkIn, mail, pdf, register, unique } from './helpers';

test('staff pages fit a phone and navigation works', async ({ page }) => {
  await register(page, 'Phone Firm'); const { id } = await call<{ id: string }>(page, 'POST', '/clients', { companyName: 'Phone Client', contactPerson: 'P', email: `${unique('p')}@e2e.example` });
  for (const path of ['/dashboard', '/clients', `/clients/${id}`, '/requests', '/requests/new', '/documents', '/review', '/calendar', '/templates', '/recurring', '/reminders', '/reports', '/team', '/activity', '/settings/organization']) { await page.goto(path); await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0); }
  await page.getByRole('button', { name: 'Open navigation' }).click(); await page.getByRole('link', { name: 'Calendar' }).click(); await expect(page.getByRole('heading', { name: 'Calendar' })).toBeVisible();
});
test('the portal works on a phone', async ({ page, browser, request }) => {
  await register(page, 'Portal Firm'); const email = `${unique('m')}@e2e.example`; const { id } = await call<{ id: string }>(page, 'POST', '/clients', { companyName: 'Mobile Co', contactPerson: 'Mo', email });
  await call(page, 'POST', '/requests', { clientId: id, title: 'Phone upload', dueDate: isoIn(4), send: true, sections: [{ name: 'Bank', items: [{ name: 'Statement' }, { name: 'Loan' }] }] });
  const portal = await (await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true })).newPage(); await portal.goto(linkIn(await mail(request, email, /Documents needed/))); await expect(portal.getByRole('button', { name: 'Take photo' }).first()).toBeVisible();
  await portal.getByLabel('Upload Statement').setInputFiles(pdf('Statement')); await expect(portal.getByText('Ready to submit')).toBeVisible(); await portal.getByRole('button', { name: "I don't have this" }).click(); await portal.getByLabel('Reason').fill('No loan this year'); await portal.getByRole('button', { name: 'Send explanation' }).click(); await expect(portal.getByText(/You told us this is unavailable/)).toBeVisible();
  expect(await portal.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0); await portal.reload(); await expect(portal.getByText('Ready to submit')).toBeVisible();
});
