import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { openAccount } from '../fixtures/main-navigation';

test('saves a selected photo, shows it on the home recipe, and removes it from the edit form', async ({
  page,
}) => {
  const actor = JSON.parse(
    execFileSync(process.execPath, ['--import', 'tsx', 'test/create-browser-edit-actor.ts'], {
      cwd: join(__dirname, '../../backend'),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  ) as { credential: string };
  await page.context().addCookies([
    {
      name: 'barbook-session-dev',
      value: actor.credential,
      url: 'http://127.0.0.1',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  await page.goto('/cocktails/new');
  await expect(page.getByLabel('Prendre une photo', { exact: true })).toHaveAttribute(
    'capture',
    'environment',
  );
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 16;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#d47835';
    context.fillRect(0, 0, 16, 16);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const image = { name: 'daiquiri.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
  await page.getByLabel('Choisir une image', { exact: true }).setInputFiles(image);
  await expect(page.getByAltText('Aperçu de la photo sélectionnée')).toBeVisible();

  const name = `Daiquiri photo ${randomUUID()}`;
  await page.getByRole('textbox', { name: /^Nom \*/ }).fill(name);
  await page.getByRole('textbox', { name: /^Verre/ }).fill('Coupe');
  await page.getByRole('combobox', { name: /^Ingrédient/ }).fill('Rhum blanc');
  await page.getByRole('combobox', { name: /^Unité/ }).selectOption('CL');
  await page.getByRole('spinbutton', { name: /^Quantité/ }).fill('6');
  await page.getByRole('spinbutton', { name: /^Degré alcoolique/ }).fill('40');
  await page.getByRole('textbox', { name: /Étape\s+1/ }).fill('Secouer au shaker.');
  await page.getByRole('button', { name: 'Créer le cocktail', exact: true }).click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(page.getByAltText(name)).toHaveAttribute('src', /^blob:/);
  const recipe = new URL(page.url()).pathname;

  await page.goto('/');
  await expect(page.getByRole('article', { name })).toBeVisible();
  const featured = page.locator('.featured-photo img');
  await expect(featured).toHaveAttribute('src', /^blob:/);
  await expect
    .poll(() => featured.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);

  await page.goto(recipe);
  await page.getByRole('link', { name: 'Modifier la recette', exact: true }).click();
  await expect(page.getByAltText('Photo actuelle')).toHaveAttribute('src', /^blob:/);
  await page.getByRole('button', { name: 'Retirer la photo', exact: true }).click();
  await page.getByRole('button', { name: 'Enregistrer la recette', exact: true }).click();
  await expect(page.getByText('Recette enregistrée.', { exact: true })).toBeVisible();

  await page.goto(recipe);
  await expect(page.getByAltText(name)).toHaveAttribute('src', '/placeholder-cocktail.png');
  await openAccount(page);
  const logout = page.getByRole('button', { name: 'Déconnexion', exact: true });
  await logout.click({ delay: 100 });
  await expect(page).toHaveURL(new RegExp(recipe + '$'));
  await logout.click({ delay: 1100 });
  await expect(page).toHaveURL(/\/login$/);
});
