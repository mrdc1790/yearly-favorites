'use strict';

// Optional release check. The standalone application has no browser-driver dependency.
const assert = require('node:assert/strict');
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PW_CORE || 'playwright-core');
const model = require('../src/model.js');
const fixture = require('../examples/reorder.json');

async function check() {
  const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
  try {
    const context = await browser.newContext({
      viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true,
      serviceWorkers: 'block', acceptDownloads: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const bundle = join(__dirname, '..', 'index.html');
    const html = await readFile(bundle);
    const personal = 'https://archive.example.test/';
    const demo = 'https://demo.example.test/';
    const unexpected = [];
    const errors = [];
    page.on('pageerror', error => errors.push(error.name));
    await context.route('**/*', route => {
      const request = route.request();
      if (request.isNavigationRequest() && request.url() === pathToFileURL(bundle).href) return route.continue();
      if (request.isNavigationRequest() && request.frame() === page.mainFrame() &&
          [personal, demo].includes(request.url()) && request.method() === 'GET') {
        return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
      }
      unexpected.push(request.resourceType());
      return route.abort();
    });
    const draft = () => page.evaluate(() => localStorage.getItem('yearly-favorites:archive-draft'));
    const tap = label => page.getByRole('button', { name: label, exact: true }).first().tap();

    // Use only the fictional archive and a fresh, nonpersistent browser context.
    await page.goto(personal);
    await page.setInputFiles('#archive-file', {
      name: 'fictional.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fixture)),
    });
    await tap('Open archive');
    const original = await draft();
    assert.deepEqual(model.readArchive(original), fixture);
    await page.goto(demo);
    assert.equal(await draft(), null);
    await tap('Explore a sample');
    await page.locator('#leave-sample').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await draft(), null);
    await page.tap('#leave-sample');
    assert.equal(await draft(), null);
    await page.goto(personal);
    assert.equal(await draft(), original);
    await page.reload();
    assert.equal(await draft(), original);

    // A download is the explicit bridge. No service worker or cached site is required.
    const [saved] = await Promise.all([page.waitForEvent('download'), page.tap('#save-archive')]);
    const path = await saved.path();
    assert.deepEqual(model.readArchive(await readFile(path, 'utf8')), fixture);
    await context.setOffline(true);
    await page.goto(pathToFileURL(bundle).href);
    await page.setInputFiles('#archive-file', path);
    await tap('Open archive');
    await page.locator('#board-nav').getByRole('button', { name: 'Books', exact: true }).tap();
    await page.locator('.card-ranking').first().tap();
    assert.deepEqual(await page.locator('dialog li').allTextContents(), fixture.years[0].boards[0].picks[1].ranking.entries);
    assert.deepEqual(model.readArchive(await draft()), fixture);
    assert.deepEqual(unexpected, []);
    assert.deepEqual(errors, []);
    console.log('Fictional demo isolation, download and offline restore passed.');
  } finally {
    await browser.close();
  }
}

check().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
