import { test, expect } from '@playwright/test';
import { arpLibrary } from '../public/model.js';

const memory = '#patch-library';
const action = (page, name) => page.locator(memory + ' [data-action="' + name + '"]');

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.locator('#browse-library').click();
});

test('selection and envelope follow the visible page and keyboard across page boundaries', async ({ page }) => {
  const selected = page.locator('.library-result[aria-pressed=true]');
  const name = page.locator('#library-name');
  const trace = page.locator('.memory-trace');
  const initial = await trace.getAttribute('d');
  await expect(page.locator('.memory-envelope dd')).toHaveText(['12 ms', '280 ms', '65%', '320 ms']);
  await action(page, 'next').click();
  await expect(selected).toHaveAttribute('data-entry', arpLibrary[24].id);
  await expect(name).toHaveText(arpLibrary[24].name);
  await selected.focus();
  await page.keyboard.press('ArrowUp');
  await expect(selected).toHaveAttribute('data-entry', arpLibrary[23].id);
  await expect(selected).toBeFocused();
  await expect(selected).toBeInViewport();
  await expect(trace).not.toHaveAttribute('d', initial);
  await page.keyboard.press('ArrowDown');
  await expect(selected).toHaveAttribute('data-entry', arpLibrary[24].id);
  await expect(selected).toBeFocused();
  await expect(selected).toBeInViewport();
  await page.keyboard.press('/');
  await expect(page.locator('#library-search')).toBeFocused();
});

test('a space in search is text, Space on a result previews and Enter loads the selection', async ({ page }) => {
  const search = page.locator('#library-search');
  await search.pressSequentially('rubber pulse');
  await expect(search).toHaveValue('rubber pulse');
  await expect(action(page, 'stop')).toBeHidden();
  await page.keyboard.press('ArrowDown');
  const row = page.locator('.library-result[aria-pressed=true]');
  await expect(row).toBeFocused();
  const name = await page.locator('#library-name').textContent();
  await page.keyboard.press('Space');
  await expect(action(page, 'stop')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.locator('#library-status')).toHaveText('Preview stopped.');
  await expect(action(page, 'preview')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator(memory)).toBeHidden();
  await expect(page.locator('#preset')).toHaveValue(name);
});

test('mobile filters recover from no matches and leave the transport in view', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const reset = page.locator('#memory-reset');
  await expect(reset).toBeDisabled();
  await page.locator('#library-scope').selectOption('saved');
  await page.locator('#library-search').fill('unmatched search');
  await expect(page.locator('.memory-envelope')).toBeHidden();
  await expect(action(page, 'preview')).toBeDisabled();
  await reset.click();
  await expect(reset).toBeDisabled();
  await expect(page.locator('#library-search')).toBeFocused();
  await expect(page.locator('#library-scope')).toHaveValue('all');
  await expect(page.locator('.memory-envelope')).toBeVisible();
  for (const control of ['load', 'preview', 'favorite']) {
    await expect(action(page, control)).toBeInViewport({ ratio: 1 });
  }
  expect(await page.locator(memory).evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1);
});

test('saving past the first page lands on the new memory with its own ADSR values', async ({ page }) => {
  await page.evaluate((patch) => {
    const entries = Array.from({ length: 24 }, (_, i) => ['Take ' + i, patch]);
    localStorage.setItem('2600-patches', JSON.stringify(Object.fromEntries(entries)));
  }, arpLibrary[0].patch);
  await page.reload();
  await page.locator('#browse-library').click();
  await page.locator('#library-save summary').click();
  await page.locator('#library-save-name').fill('Take final');
  await page.locator('#library-save-submit').click();
  await expect(page.locator('#library-name')).toHaveText('Take final');
  await expect(page.locator('#library-page')).toContainText('Page 2');
  await expect(page.locator('.library-result[aria-pressed=true]')).toBeFocused();
  await expect(page.locator('.memory-envelope dd')).toHaveText(['12 ms', '280 ms', '65%', '320 ms']);
});
