import { test, expect, type Page } from '@playwright/test';
import path from 'node:path';

const VIEWPORTS = [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 900 },
];

const PAGES = ['/', '/connexion', '/inscription'];

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const vw = window.innerWidth;
    // Elements inside an overflow-hidden/auto/scroll ancestor are clipped or
    // scrollable by design (decorative watermarks, CLI code block) — their
    // rects legitimately exceed the viewport without overflowing the page.
    // Stop at <body>: its global overflow-x-clip is the masking we police.
    const isClippedByAncestor = (el: HTMLElement) => {
      let n: HTMLElement | null = el;
      while (n && n !== document.body) {
        const o = getComputedStyle(n).overflowX;
        if (o === 'hidden' || o === 'clip' || o === 'auto' || o === 'scroll') return true;
        n = n.parentElement;
      }
      return false;
    };
    let maxRight = 0;
    let widest = '';
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('body *'))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || isClippedByAncestor(el)) continue;
      if (r.right > maxRight) {
        maxRight = r.right;
        widest = `${el.tagName}.${String((el as unknown as SVGElement).className?.baseVal ?? el.className).slice(0, 60)}`;
      }
    }
    return { vw, maxRight, widest, scrollWidth: document.documentElement.scrollWidth };
  });
  expect(
    overflow.maxRight,
    `widest element ${overflow.widest} right=${overflow.maxRight} viewport=${overflow.vw}`
  ).toBeLessThanOrEqual(overflow.vw + 1);
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.vw + 1);
}

for (const vp of VIEWPORTS) {
  for (const route of PAGES) {
    test(`no horizontal overflow at ${vp.width}x${vp.height} on ${route}`, async ({ page }, testInfo) => {
      await page.setViewportSize(vp);
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      // Measure only once CSS is applied (unstyled rects are meaningless).
      await page.waitForFunction(() => {
        const h = document.querySelector('header');
        return h !== null && getComputedStyle(h).position === 'sticky';
      });
      await page.evaluate(() => document.fonts.ready);
      await expect(page.getByRole('banner')).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: path.join(
          testInfo.outputDir,
          `screenshot-${route.replace(/\//g, '_') || 'home'}-${vp.width}x${vp.height}.png`
        ),
        fullPage: false,
      });
    });
  }
}

test('hero headline and primary CTA are above the fold at 390x844', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const h = document.querySelector('header');
    return h !== null && getComputedStyle(h).position === 'sticky';
  });

  const hero = page.locator('section').first();
  await expect(hero.locator('h1')).toBeVisible();
  // Desktop-only panel is first in the DOM; the mobile list is last.
  await expect(hero.getByText('25 Mo').last()).toBeVisible();

  const cta = await hero.locator('a[href="#deposer"]').boundingBox();
  expect(cta, 'hero primary CTA should be rendered').not.toBeNull();
  expect(cta!.y + cta!.height).toBeLessThanOrEqual(844);

  const headline = await hero.locator('h1').boundingBox();
  expect(headline!.y + headline!.height).toBeLessThanOrEqual(844);

  // Mobile order: the ASCII art block comes first, hero info below it
  // (no overlap — the art is not hidden behind the card).
  const art = await hero.locator('#ascii-hero-canvas').boundingBox();
  expect(art, 'hero canvas should render').not.toBeNull();
  expect(art!.height).toBeGreaterThanOrEqual(250);
  expect(art!.y + art!.height).toBeLessThanOrEqual(headline!.y + 8);
});

test('mobile footer: groups side by side, links are 44px tap targets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const h = document.querySelector('header');
    return h !== null && getComputedStyle(h).position === 'sticky';
  });

  const footer = page.locator('footer');
  const produit = await footer.getByText('Produit', { exact: true }).boundingBox();
  const compte = await footer.getByText('Compte', { exact: true }).boundingBox();
  expect(produit, 'Produit heading should render').not.toBeNull();
  expect(compte, 'Compte heading should render').not.toBeNull();
  // Side by side on mobile (same row), Compte to the right of Produit.
  expect(Math.abs(produit!.y - compte!.y)).toBeLessThanOrEqual(8);
  expect(compte!.x).toBeGreaterThan(produit!.x);

  for (const href of ['/#deposer', '/#tarifs', '/connexion', '/inscription']) {
    const box = await footer.locator(`a[href="${href}"]`).first().boundingBox();
    expect(box, `footer link ${href} should render`).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
});

test('CLI/Pipe panel explains usage, examples and limits', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => {
    const h = document.querySelector('header');
    return h !== null && getComputedStyle(h).position === 'sticky';
  });

  await page.getByRole('button', { name: 'CLI / Pipe' }).click();
  const panel = page.locator('#cli-panel');
  await expect(panel).toBeVisible();
  await expect(panel.getByText('1 heure', { exact: false })).toBeVisible();
  await expect(panel.getByText('transfert-cli.bin', { exact: false })).toBeVisible();
  await expect(panel).toContainText('@mon-fichier.pdf');
  await expect(panel.locator('#cli-command')).toContainText('| curl');
  await expect(page.locator('#copy-cli-btn')).toBeVisible();
});

// Live PDF smoke: set E2E_PDF_SHARE_URL to a deployed /d/<id> page whose
// share is a PDF. Verifies the preview iframe carries no sandbox attribute
// (Chrome blocks its native PDF viewer in sandboxed frames) and that an
// "open in new tab" fallback exists. Skipped without the env var because
// seeding a share needs real D1/R2 bindings.
test('PDF preview iframe is not sandboxed and has a fallback link', async ({ page }) => {
  test.skip(!process.env.E2E_PDF_SHARE_URL, 'Set E2E_PDF_SHARE_URL to a deployed PDF share page');
  await page.goto(process.env.E2E_PDF_SHARE_URL!, { waitUntil: 'domcontentloaded' });
  const frame = page.locator('iframe[title^="Aperçu"]').first();
  await expect(frame).toBeVisible();
  expect(await frame.getAttribute('sandbox')).toBeNull();
  await expect(page.getByText('Ouvrir dans un nouvel onglet')).toBeVisible();
});
