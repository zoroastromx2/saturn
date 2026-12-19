import { test, expect } from '@playwright/test';

test.describe('interacciones del HUD', () => {
  test('tour y flyby alternan sus HUD', async ({ page }) => {
    await page.goto('/?quality=low');
    await expect(page.locator('#loader')).toBeHidden({ timeout: 45_000 });

    await page.click('#btn-toggle-tour');
    await expect(page.locator('#tour-hud')).toBeVisible();
    await expect(page.locator('#btn-toggle-tour')).toHaveAttribute('aria-pressed', 'true');

    await page.click('#btn-toggle-flyby');
    await expect(page.locator('#flyby-hud')).toBeVisible();
    await expect(page.locator('#tour-hud')).toBeHidden();
    await expect(page.locator('#btn-toggle-flyby')).toHaveAttribute('aria-pressed', 'true');

    await page.click('#btn-flyby-stop');
    await expect(page.locator('#flyby-hud')).toBeHidden();
  });

  test('el audio queda OFF si falla la descarga', async ({ page }) => {
    await page.route('**/audio/**', (route) => route.abort());
    await page.goto('/?quality=low');
    await expect(page.locator('#loader')).toBeHidden({ timeout: 45_000 });

    await page.click('#btn-toggle-audio');

    await expect(page.locator('#btn-toggle-audio')).toHaveAttribute('aria-pressed', 'false', {
      timeout: 15_000
    });
    await expect(page.locator('#audio-state')).toHaveText('OFF');
  });

  test('seguir sonda se limpia al cambiar objetivo y al quitar la misión', async ({ page }) => {
    await page.goto('/?quality=low');
    await expect(page.locator('#loader')).toBeHidden({ timeout: 45_000 });

    await page.selectOption('#mission-selector', 'pioneer11');
    const follow = page.locator('#btn-follow-probe');
    await expect(follow).toBeEnabled();

    await follow.click();
    await expect(follow).toHaveAttribute('aria-pressed', 'true');

    await page.click('#btn-titan');
    await expect(follow).toHaveAttribute('aria-pressed', 'false');

    await follow.click();
    await expect(follow).toHaveAttribute('aria-pressed', 'true');

    await page.selectOption('#mission-selector', '');
    await expect(follow).toBeDisabled();
    await expect(follow).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('#telemetry-target')).toHaveText('Saturno');
  });
});
