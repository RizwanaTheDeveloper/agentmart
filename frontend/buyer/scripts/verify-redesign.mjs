import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { listings } from '../src/data/listings.ts';

const base = process.env.EXPO_BUYER_TEST_URL || 'http://localhost:8081';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
await mkdir('outputs', { recursive: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Keep layout verification repeatable without requiring a live account or catalogue.
  await page.route('**/api/buyer/listings?**', route => route.fulfill({ json: { listings, nextOffset: null } }));
  for (const [width, height] of [[280, 653], [390, 844], [844, 390], [768, 1024], [1440, 1000]]) {
    await page.setViewportSize({ width, height });
    await page.goto(base);
    await expect(page.getByRole('heading', { name: 'Welcome home.' })).toBeVisible({ timeout: 90000 });
    const signIn = page.getByRole('button', { name: 'Sign In', exact: true });
    await signIn.scrollIntoViewIfNeeded();
    assert.ok((await signIn.boundingBox()).height >= 44);
    await page.getByRole('button', { name: 'Seller', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Seller', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Create an account', exact: true }).click();
    await expect(page.getByLabel('Confirm password', { exact: true })).toBeVisible();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: `outputs/redesign-account-${width}.png`, fullPage: true });
    await page.goto(`${base}/discover`);
    await expect(page.getByLabel('Search properties')).toBeVisible();
    await expect(page.getByRole('button', { name: `View ${listings[0].title}`, exact: true })).toBeVisible();
    await page.getByLabel('Search properties').fill('no-matching-property');
    await expect(page.getByText('No properties match just yet.')).toBeVisible();
    await page.getByRole('button', { name: 'Reset filters', exact: true }).first().click();
    await expect(page.getByRole('button', { name: `View ${listings[0].title}`, exact: true })).toBeVisible();
    if (width < 1000) {
      await page.getByRole('button', { name: 'Quick Saved', exact: true }).click();
      await expect(page).toHaveURL(/\/saved$/);
      await page.getByRole('button', { name: 'Quick Discover', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Find your place. Build your future.' })).toBeVisible();
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.screenshot({ path: `outputs/redesign-discover-${width}.png`, fullPage: true });
    console.log(`PASS ${width}x${height}: account, search, reset, navigation and overflow`);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
