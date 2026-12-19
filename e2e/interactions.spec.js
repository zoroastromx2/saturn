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

    await page.selectOption('#mission-selector', 'pioneer11');
    await page.click('#btn-toggle-tour');
    await expect(page.locator('#tour-hud')).toBeVisible();
    await page.selectOption('#mission-selector', '');
    await expect(page.locator('#tour-hud')).toBeHidden();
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

  test('el tema se conserva tras recargar', async ({ page }) => {
    await page.goto('/?quality=low');
    await expect(page.locator('#loader')).toBeHidden({ timeout: 45_000 });

    await page.click('#btn-toggle-theme');
    await expect(page.locator('#ui-container')).toHaveClass(/light/);
    await expect(page.locator('#btn-toggle-theme')).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await expect(page.locator('#loader')).toBeHidden({ timeout: 45_000 });
    await expect(page.locator('#ui-container')).toHaveClass(/light/);
    await expect(page.locator('#btn-toggle-theme')).toHaveAttribute('aria-pressed', 'true');
  });

  test('la máquina del tiempo conserva el historial tras recargar', async ({ page }) => {
    await page.goto('/?quality=low');
    await expect(page.locator('#loader')).toBeHidden({ timeout: 45_000 });

    await page.fill('#time-machine-input', '2004-07-01');
    await page.click('#btn-jump-time');
    await expect(page.locator('#time-machine-history')).toBeVisible();
    await expect(page.locator('#time-history-list [data-date="2004-07-01"]')).toBeVisible();

    await page.reload();
    await expect(page.locator('#loader')).toBeHidden({ timeout: 45_000 });
    await expect(page.locator('#time-history-list [data-date="2004-07-01"]')).toBeVisible();
  });

  test('el idioma se conserva tras recargar', async ({ page }) => {
    await page.goto('/?quality=low');
    await expect(page.locator('#loader')).toBeHidden({ timeout: 45_000 });

    await page.click('#btn-toggle-language');
    await expect(page.locator('option[value="huygens"]')).toHaveText('Huygens on Titan · 2005');

    await page.reload();
    await expect(page.locator('#loader')).toBeHidden({ timeout: 45_000 });
    await expect(page.locator('option[value="huygens"]')).toHaveText('Huygens on Titan · 2005');
    await expect(page.locator('#btn-toggle-language')).toHaveAttribute('data-active-lang', 'en');
  });

  test('la captura JPL descarga un PNG', async ({ page }) => {
    await page.goto('/?quality=low');
    await expect(page.locator('#loader')).toBeHidden({ timeout: 45_000 });

    const downloadPromise = page.waitForEvent('download');
    await page.click('#btn-snapshot');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^JPL_SATURN_\d{8}_\d{6}\.png$/);
  });
});
