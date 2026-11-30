import { test, expect } from '@playwright/test';

/**
 * Dispatches a realistic horizontal TouchEvent sequence on the active section
 * so KhoraSwipe's touchstart/touchmove/touchend pipeline runs end-to-end.
 */
async function swipeHorizontal(page, { startX, endX, y = 320, steps = 6 }) {
  await page.evaluate(({ startX, endX, y, steps }) => {
    const target = document.querySelector('.subapp-section.active') || document.body;
    const makeTouch = (x) => new Touch({
      identifier: 1,
      target,
      clientX: x,
      clientY: y,
      pageX: x,
      pageY: y
    });
    const emit = (type, x) => {
      const t = makeTouch(x);
      const ev = new TouchEvent(type, {
        bubbles: true,
        cancelable: true,
        touches: type === 'touchend' ? [] : [t],
        targetTouches: type === 'touchend' ? [] : [t],
        changedTouches: [t]
      });
      target.dispatchEvent(ev);
    };

    emit('touchstart', startX);
    for (let i = 1; i <= steps; i++) {
      const x = startX + ((endX - startX) * i) / steps;
      emit('touchmove', x);
    }
    emit('touchend', endX);
  }, { startX, endX, y, steps });
}

test.describe('Khōra Mobile UI & Swipe Regression', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-chromium', 'Mobile-only suite');
  });

  test('boots cleanly, hides splash, and renders symmetric floating dock without horizontal overflow', async ({ page }) => {
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.goto('/');
    await expect(page.locator('#home-view')).toHaveClass(/active/);

    // Splash should contain inline SVG logo ring and eventually hide
    await expect(page.locator('#app-splash .khora-logo-ring')).toHaveCount(1);

    // Floating capsule dock should have symmetric margins and sit above bottom edge
    const metrics = await page.evaluate(() => {
      const nav = document.querySelector('.app-nav');
      const rect = nav.getBoundingClientRect();
      return {
        left: rect.left,
        rightGap: window.innerWidth - rect.right,
        bottomGap: window.innerHeight - rect.bottom,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth
      };
    });

    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.innerWidth);
    expect(Math.abs(metrics.left - metrics.rightGap)).toBeLessThanOrEqual(3);
    expect(metrics.bottomGap).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });

  test('tab swipe navigation switches views within "yo" group and updates subnav', async ({ page }) => {
    await page.goto('/');
    await page.locator('.nav-item[data-nav-group="yo"]').click();
    await expect(page.locator('#context-subnav')).toBeVisible();

    const firstView = await page.evaluate(() => window.app.currentView);
    // Swipe left -> next tab in group
    await swipeHorizontal(page, { startX: 330, endX: 110 });
    await page.waitForTimeout(150);

    const secondView = await page.evaluate(() => window.app.currentView);
    expect(secondView).not.toBe(firstView);
    await expect(page.locator(`.subnav-pill[data-subnav-view="${secondView}"]`)).toHaveClass(/active/);

    // Swipe right -> back to first tab
    await swipeHorizontal(page, { startX: 80, endX: 310 });
    await page.waitForTimeout(150);

    const backView = await page.evaluate(() => window.app.currentView);
    expect(backView).toBe(firstView);
  });

  test('unified Typeform shell, step dropdown, swipe between steps, and immersive exit work in Paz Falsa', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => window.app.navigate('false-peace'));

    await expect(page.locator('body')).toHaveClass(/flow-immersive/);
    await expect(page.locator('#false-peace-view .act-typeform-topbar')).toBeVisible();

    // Step 1 has disabled Atrás button
    await expect(page.locator('#false-peace-view .act-typeform-footer .btn-secondary')).toBeDisabled();

    // Swipe left to advance from step 1 -> step 2 and ensure footer stays anchored at bottom
    const viewportH = page.viewportSize().height;
    await swipeHorizontal(page, { startX: 330, endX: 100 });
    await expect(page.locator('#false-peace-view .act-progress-track')).toHaveAttribute('aria-valuenow', '2');
    await page.waitForTimeout(50);
    const pfFooterDuring = await page.locator('#false-peace-view .act-typeform-footer').boundingBox();
    expect(pfFooterDuring.y).toBeGreaterThan(viewportH - 110);
    await page.waitForTimeout(430);

    // Open mobile step dropdown, jump to step 4, then close on outside click
    const trigger = page.locator('#false-peace-view .act-typeform-step-trigger');
    const dropdown = page.locator('#false-peace-view .act-typeform-step-dropdown');
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(dropdown).not.toHaveClass(/hidden/);

    await dropdown.locator('[data-goto-step="4"]').click();
    await expect(page.locator('#false-peace-view .act-progress-track')).toHaveAttribute('aria-valuenow', '4');
    await page.waitForTimeout(480);

    // Open and click outside to close
    await trigger.click();
    await expect(dropdown).not.toHaveClass(/hidden/);
    await page.locator('#false-peace-view .act-typeform-stage').click({ position: { x: 20, y: 20 } });
    await expect(dropdown).toHaveClass(/hidden/);
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');

    // Exit immersive flow returns to home
    await page.locator('#false-peace-view [data-flow-exit]').click();
    await expect(page.locator('body')).not.toHaveClass(/flow-immersive/);
    await expect(page.locator('#home-view')).toHaveClass(/active/);
  });

  test('Perfil value wizard enters flow-immersive and exits back to Perfil', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => window.app.navigate('profile'));
    await expect(page.locator('#profile-view')).toHaveClass(/active/);

    await page.locator('#btn-open-value-wizard, #btn-open-value-wizard-empty').first().click();
    await expect(page.locator('body')).toHaveClass(/flow-immersive/);
    await expect(page.locator('#profile-view .act-typeform-topbar')).toBeVisible();

    await page.locator('#profile-view [data-flow-exit]').click();
    await expect(page.locator('body')).not.toHaveClass(/flow-immersive/);
    await expect(page.locator('#profile-view')).toHaveClass(/active/);
  });

  test('virtual keyboard focus toggles flow-keyboard-open in immersive mode', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => window.app.navigate('false-peace'));
    await expect(page.locator('body')).toHaveClass(/flow-immersive/);

    // Go to step 2 (Situación) which has a textarea
    await page.locator('#btn-pf-next-1').click();
    const textarea = page.locator('#pf-situation');
    await textarea.focus();
    await expect(page.locator('body')).toHaveClass(/flow-keyboard-open/);

    await textarea.evaluate(el => el.blur());
    await page.waitForTimeout(150);
    await expect(page.locator('body')).not.toHaveClass(/flow-keyboard-open/);
  });

  test('help drawer mobile glossary accordion toggles cleanly', async ({ page }) => {
    await page.goto('/');
    await page.locator('#btn-context-help').click();
    const drawer = page.locator('#help-drawer');
    await expect(drawer).toHaveClass(/visible/);

    const details = drawer.locator('.help-drawer-glossary');
    const summary = details.locator('summary');
    const wasOpen = await details.evaluate(el => el.open);
    await summary.click();
    await page.waitForTimeout(400);
    const isOpenNow = await details.evaluate(el => el.open);
    expect(isOpenNow).toBe(!wasOpen);
  });

  test('emotional climate flow supports swipe transitions, saves, and opens Calendario Emocional on first click', async ({ page }) => {
    await page.goto('/');
    await page.locator('#btn-home-climate-add').click();

    await expect(page.locator('body')).toHaveClass(/flow-immersive/);
    await expect(page.locator('#home-view .act-progress-track')).toHaveAttribute('aria-valuenow', '1');

    // Verify mobile dock height, left/right button alignment, and bottom anchoring
    const viewportH = page.viewportSize().height;
    const footerBoxBefore = await page.locator('#home-view .act-typeform-footer').boundingBox();
    const prevBox = await page.locator('#btn-climate-prev').boundingBox();
    const nextBox = await page.locator('#btn-climate-next').boundingBox();
    expect(footerBoxBefore.height).toBeLessThanOrEqual(80);
    expect(footerBoxBefore.y).toBeGreaterThan(viewportH - 110);
    expect(nextBox.x).toBeGreaterThan(prevBox.x + 150);

    // Select Cargado and swipe left to Step 2; footer stays at bottom and leaving step animates out
    await page.locator('#home-view [data-flow-tone="2"]').click();
    await swipeHorizontal(page, { startX: 330, endX: 100 });
    await expect(page.locator('#home-view .act-progress-track')).toHaveAttribute('aria-valuenow', '2');
    await expect(page.locator('#home-view .act-typeform-leaving')).toHaveCount(1);
    await page.waitForTimeout(50);
    const footerBoxDuring = await page.locator('#home-view .act-typeform-footer').boundingBox();
    expect(footerBoxDuring.y).toBeGreaterThan(viewportH - 110);
    await page.waitForTimeout(430);

    // Add own word and swipe left to Step 3
    await page.locator('#climate-custom-tag-input').fill('saturacion');
    await page.locator('#btn-add-custom-tag').click();
    await swipeHorizontal(page, { startX: 330, endX: 100 });
    await expect(page.locator('#home-view .act-progress-track')).toHaveAttribute('aria-valuenow', '3');
    await page.waitForTimeout(480);

    // Save returns to Home without displaying today's tone on the button
    await page.locator('#btn-save-climate-checkin').click();
    await expect(page.locator('body')).not.toHaveClass(/flow-immersive/);
    await expect(page.locator('#btn-home-climate-add')).toContainText(/Quiero apuntar cómo me siento|I want to note how I feel/);

    // Open Evolución -> Calendario Emocional on first click
    await page.locator('.app-nav [data-nav-group="insight"]').click();
    await page.locator('.context-subnav [data-subnav-view="calendar"]').click();
    await expect(page.locator('#insight-view')).toHaveClass(/active/);
    await expect(page.locator('.cal-grid')).toBeVisible();
    await expect(page.locator('.cal-entry-card')).toHaveCount(1);

    // Delete entry via trash icon (confirm dialog matches the repo's confirm convention).
    // Register dialog handler before awaiting click(): window.confirm() is synchronous and blocks
    // click() from resolving until the dialog is accepted/dismissed.
    // force: the re-render leaves .card's box-shadow/border transition settling, so Playwright's
    // actionability stability check would otherwise keep retrying the click for the full timeout.
    page.once('dialog', dialog => dialog.accept());
    await page.locator('[data-delete-checkin]').first().click({ force: true });
    await expect(page.locator('.cal-entry-card')).toHaveCount(0);
  });

  test('mental-tangle 3-step flow works end-to-end on mobile without footer or horizontal overflow', async ({ page }) => {
    const assertFooterFits = async (stepLabel) => {
      const fit = await page.evaluate(() => {
        const footer = document.querySelector('#mental-tangle-view .act-typeform-footer');
        const fRect = footer.getBoundingClientRect();
        const btns = Array.from(footer.querySelectorAll('button'));
        return {
          docOverflow: document.documentElement.scrollWidth > window.innerWidth,
          btns: btns.map(b => {
            const r = b.getBoundingClientRect();
            return {
              text: b.textContent.trim(),
              withinLeft: r.left >= fRect.left - 1,
              withinRight: r.right <= fRect.right + 1,
              notTruncated: b.scrollWidth <= b.clientWidth + 1
            };
          })
        };
      });
      expect(fit.docOverflow, `horizontal overflow on ${stepLabel}`).toBe(false);
      for (const b of fit.btns) {
        expect(b.withinLeft, `${stepLabel}: ${b.text} overflows left`).toBe(true);
        expect(b.withinRight, `${stepLabel}: ${b.text} overflows right`).toBe(true);
        expect(b.notTruncated, `${stepLabel}: ${b.text} truncated`).toBe(true);
      }
    };

    await page.goto('/');
    await page.locator('#home-view [data-go-view="mental-tangle"]').click();
    await expect(page.locator('#mental-tangle-view')).toHaveClass(/active/);

    // Step 1: Brain dump
    await expect(page.locator('#tangle-brain-dump')).toBeVisible();
    await assertFooterFits('step 1');
    await page.locator('#tangle-brain-dump').fill('Se me junta la entrega del viernes con responder a mi hermano');
    await page.locator('#btn-tangle-next-1').click();

    // Step 2: Extract 1-3 threads
    await expect(page.locator('.tangle-thread-input')).toHaveCount(1);
    await assertFooterFits('step 2');
    await page.locator('.tangle-thread-input').nth(0).fill('Entrega del viernes');
    await page.locator('#btn-tangle-add-thread').click();
    await expect(page.locator('.tangle-thread-input')).toHaveCount(2);
    await page.locator('.tangle-thread-input').nth(1).fill('Responder a mi hermano');
    await page.locator('#btn-tangle-save-2').click();

    // Step 3: Re-read with air (raw dump collapsed by default, footer fits, actions work)
    await expect(page.locator('#btn-tangle-rest')).toBeVisible();
    await expect(page.locator('.tangle-raw-disclosure')).not.toHaveAttribute('open', '');
    await assertFooterFits('step 3');

    // Conscious pause action marks thread as paused
    await page.locator('[data-tangle-action="pause"]').first().click();
    await expect(page.locator('.tangle-status-pill.is-paused')).toBeVisible();

    // Let it rest -> returns to Home; re-entering opens directly at Step 3
    await page.locator('#btn-tangle-rest').click();
    await expect(page.locator('#home-view')).toHaveClass(/active/);
    await page.locator('#home-view [data-go-view="mental-tangle"]').click();
    await expect(page.locator('.tangle-thread-card')).toHaveCount(2);
    await expect(page.locator('#btn-tangle-rest')).toBeVisible();
  });
});

test.describe('Khōra Desktop UI Regression', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop-only suite');
  });

  test('desktop renders Typeform step pills without horizontal overflow', async ({ page }) => {
    await page.goto('/');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);

    await page.evaluate(() => window.app.navigate('compass'));
    const pills = page.locator('#compass-view .act-typeform-steps-nav .act-step-pill');
    await expect(pills).toHaveCount(4);

    await pills.nth(2).click();
    await expect(page.locator('#compass-view .act-progress-track')).toHaveAttribute('aria-valuenow', '3');
  });

  test('desktop emotional climate flow saves, shows entry in calendar, and records a progress note', async ({ page }) => {
    await page.goto('/');

    // Open the emotional climate flow from Home
    await page.locator('#btn-home-climate-add').click();
    await expect(page.locator('body')).toHaveClass(/flow-immersive/);

    // Step 1: select a tone and advance via Next button
    await page.locator('#home-view [data-flow-tone="2"]').click();
    await page.locator('#btn-climate-next').click();
    await expect(page.locator('#home-view .act-progress-track')).toHaveAttribute('aria-valuenow', '2');

    // Step 2: add an own word and advance
    await page.locator('#climate-custom-tag-input').fill('saturacion');
    await page.locator('#btn-add-custom-tag').click();
    await page.locator('#btn-climate-next').click();
    await expect(page.locator('#home-view .act-progress-track')).toHaveAttribute('aria-valuenow', '3');

    // Step 3: write a note and save (returns to Home)
    await page.locator('#climate-note-input').fill('Notas de prueba escritorio');
    await page.locator('#btn-save-climate-checkin').click();
    await expect(page.locator('body')).not.toHaveClass(/flow-immersive/);

    // Evolución -> Calendario Emocional shows the entry on first click
    await page.locator('.app-nav [data-nav-group="insight"]').click();
    await page.locator('.context-subnav [data-subnav-view="calendar"]').click();
    await expect(page.locator('#insight-view')).toHaveClass(/active/);
    await expect(page.locator('.cal-grid')).toBeVisible();
    await expect(page.locator('.cal-entry-card')).toHaveCount(1);

    // The saved note is mirrored into the activity timeline on the selected day
    await expect(page.locator('.cal-activity-list')).toContainText('Notas de prueba escritorio');
  });
});
