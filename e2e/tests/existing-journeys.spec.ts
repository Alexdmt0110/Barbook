import { openAccount, openMainNavigation, selectDisplayTheme } from '../fixtures/main-navigation';
import { captureControlThemes } from '../fixtures/control-theme-captures';
import { globalLogoutJourney } from '../fixtures/global-logout-journey';
import { exerciseDraftQuota, acceptDraftNavigation, loseCreationResponse, restoreConflictedOrganization, restoreCreationAfterRefresh } from '../fixtures/draft-journeys';
import { expect, Page, test } from '@playwright/test';
import { browserFixtureEmail } from '../fixtures/registration-emails';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const password = 'Synthetic E2E fixture password 42!';

async function browserHeaders(page: Page): Promise<Record<string, string>> {
  const result = await page.request.get('http://127.0.0.1:3000/api/auth/me');
  expect(result.status()).toBe(200);
  const auth = (await result.json()) as {
    user: { id: string };
    workspaceId: string;
    csrfToken: string;
  };
  return {
    Origin: 'http://127.0.0.1:4200',
    'X-Barbook-Request': '1',
    'X-Barbook-CSRF': auth.csrfToken,
    'X-Barbook-Expected-User': auth.user.id,
    'X-Barbook-Expected-Workspace': auth.workspaceId,
  };
}

async function fillRecipeForm(page: Page, name: string): Promise<void> {
  await page.getByRole('textbox', { name: /^Nom \*/ }).fill(name);
  await page.getByRole('textbox', { name: /^Verre/ }).fill('Coupe');
  await page.getByRole('combobox', { name: /^Ingrédient/ }).fill('Fixture Gin');
  await page.getByRole('combobox', { name: /^Unité/ }).selectOption('CL');
  await page.getByRole('spinbutton', { name: /^Quantité/ }).fill('5');
  await page.getByRole('spinbutton', { name: /^Degré alcoolique/ }).fill('40');
  await page
    .getByRole('textbox', { name: /Étape\s+1/ })
    .fill('Shaker avec de la glace puis filtrer.');
}

test('register, create, classify, manage folders and log back in', async ({ page }, testInfo) => {
  acceptDraftNavigation(page);
  const suffix = randomUUID().slice(0, 8);
  const email = browserFixtureEmail(testInfo.project.name, 'browser');
  const prefix = `QA e2e ${suffix}`;
  const name = `${prefix} <b>Citron</b>`;
  const tagName = `E2E-${suffix}`;
  const collectionName = `Collection ${suffix}`;

  await page.goto('/register');
  await page.getByLabel('Nom affiché', { exact: true }).fill('Fixture E2E');
  await page.getByLabel('Nom affiché', { exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Adresse email', { exact: true })).toBeFocused();
  await page.getByLabel('Adresse email', { exact: true }).fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Créer mon Barbook', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:4200/');
  await (await openMainNavigation(page))
    .getByRole('link', { name: 'Dossiers', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Aucun dossier à afficher', exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel('Nom du dossier', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: 'Nouveau dossier', exact: true }).click();
  await expect(page.getByLabel('Nom du dossier', { exact: true })).toBeFocused();
  await page.getByLabel('Nom du dossier', { exact: true }).fill(collectionName);
  const emptyFolderResponse = page.waitForResponse(
    (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/folders',
  );
  await page.getByLabel('Nom du dossier', { exact: true }).focus();
  await page.keyboard.press('Enter');
  const emptyFolderCreation = await emptyFolderResponse;
  expect(emptyFolderCreation.status()).toBe(201);
  const collection = (await emptyFolderCreation.json()) as { id: string };
  await expect(page).toHaveURL(`http://127.0.0.1:4200/folders/${collection.id}`);
  await expect(
    page.getByRole('heading', { name: collectionName, exact: true, level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Aucune recette à afficher', exact: true }),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    animations: 'disabled',
    path: testInfo.outputPath('empty-folder.png'),
    fullPage: true,
  });
  await (await openMainNavigation(page))
    .getByRole('link', { name: 'Mes cocktails', exact: true })
    .click();
  await page.getByRole('link', { name: /Nouveau cocktail/ }).click();
  await expect(page).toHaveURL(/\/cocktails\/new$/);

  await fillRecipeForm(page, name);
  await restoreCreationAfterRefresh(page, name);
  const abandonDraft = page.getByRole('button', { name: 'Abandonner le brouillon', exact: true });
  expect((await abandonDraft.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await captureControlThemes(page, testInfo, 'creation-draft-controls');
  await abandonDraft.focus();
  await page.screenshot({path: testInfo.outputPath('creation-draft-controls.png'), fullPage: true, animations: 'disabled'});
  const createdResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/cocktails',
  );
  await page.getByRole('button', { name: 'Créer le cocktail', exact: true }).click();
  const creation = await createdResponse;
  expect(creation.status()).toBe(201);
  const created = (await creation.json()) as { id: string; slug: string };
  await expect(page).toHaveURL(`http://127.0.0.1:4200/cocktails/${created.slug}`);
  const title = page.getByRole('heading', { name, exact: true, level: 1 });
  await expect(title).toBeVisible();
  await expect(title.locator('b')).toHaveCount(0);

  await expect(page.locator('main input, main select, main textarea')).toHaveCount(0);
  const pencil = page.getByRole('link', { name: 'Modifier la recette', exact: true });
  await pencil.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`http://127.0.0.1:4200/cocktails/id/${created.id}/edit`);
  await page.getByRole('button', { name: 'Modifier les dossiers et tags', exact: true }).click();

  const folderNames = [`E2E dossier ${suffix}`, `E2E autre <i>${suffix}</i> ${'x'.repeat(35)}`];
  const folders: { id: string; name: string }[] = [];
  for (const folderName of folderNames) {
    await page.getByLabel('Nom du nouveau dossier', { exact: true }).fill(folderName);
    const response = page.waitForResponse(
      (r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/folders',
    );
    await page.getByRole('button', { name: 'Créer', exact: true }).click();
    const creation = await response;
    expect(creation.status()).toBe(201);
    folders.push((await creation.json()) as { id: string; name: string });
    await expect(page.getByRole('checkbox', { name: folderName, exact: true })).toBeChecked();
  }
  const folder = folders[0];
  await expect(page.getByRole('checkbox', { name: folderNames[0], exact: true })).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.getByLabel('Nom du nouveau tag', { exact: true }).fill(tagName);
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  const removals = page.locator('app-cocktail-organization-editor').getByRole('button', {name: /^Retirer le (dossier|tag) /});
  await expect(removals).toHaveCount(3);
  for (const button of await removals.all()) {
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await captureControlThemes(page, testInfo, 'classification-controls');
  await removals.first().focus();
  await page.keyboard.press('Tab');
  await expect(removals.nth(1)).toBeFocused();
  await page.screenshot({path: testInfo.outputPath('classification-control-focus.png'), fullPage: true, animations: 'disabled'});

  const savedResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      new URL(response.url()).pathname.endsWith('/organization'),
  );
  await page.getByRole('button', { name: 'Enregistrer l’organisation', exact: true }).click();
  expect((await savedResponse).status()).toBe(200);

  const reloadedResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' &&
      new URL(response.url()).pathname === `/api/cocktails/${created.slug}`,
  );
  await page.reload();
  await page.getByRole('button', { name: 'Modifier les dossiers et tags', exact: true }).click();
  const detail = (await (await reloadedResponse).json()) as {
    ingredients: { amount: number }[];
    folder: { id: string };
    folders: { id: string; name: string }[];
    organizationVersion: number;
    tags: { id: string; name: string }[];
  };
  expect(detail.ingredients[0].amount).toBe(50);
  expect(detail.folders.map((f) => f.id).sort()).toEqual(folders.map((f) => f.id).sort());
  expect(detail.organizationVersion).toBe(1);
  expect(detail.tags.map((tag) => tag.name)).toEqual([tagName]);
  for (const folderName of folderNames)
    await expect(page.getByRole('checkbox', { name: folderName, exact: true })).toBeChecked();
  await expect(
    page.getByRole('button', { name: `Retirer le tag ${tagName}`, exact: true }),
  ).toBeVisible();

  // A second real client changes the version; the UI must preserve its stale draft.
  const remoteHeaders = await browserHeaders(page);
  const concurrentTag = `Concurrent ${suffix}`;
  const remoteSave = await page.request.put(
    `http://127.0.0.1:3000/api/cocktails/${created.slug}/organization`,
    {
      headers: remoteHeaders,
      data: { folderIds: folders.map((f) => f.id), tagNames: [tagName, concurrentTag], expectedVersion: 1 },
    },
  );
  expect(remoteSave.status()).toBe(200);
  expect(((await remoteSave.json()) as { organizationVersion: number }).organizationVersion).toBe(2);
  // Return to the original set through a real second change: the old version must still be stale.
  const remoteReturn = await page.request.put(
    `http://127.0.0.1:3000/api/cocktails/${created.slug}/organization`,
    { headers: remoteHeaders, data: { folderIds: folders.map((f) => f.id), tagNames: [tagName], expectedVersion: 2 } },
  );
  expect(remoteReturn.status()).toBe(200);
  expect(((await remoteReturn.json()) as { organizationVersion: number }).organizationVersion).toBe(3);
  await page.getByLabel('Nom du nouveau tag', { exact: true }).fill('Draft');
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  const conflictResponse = page.waitForResponse(
    (r) => r.request().method() === 'PUT' && new URL(r.url()).pathname.endsWith('/organization'),
  );
  await page.getByRole('button', { name: 'Enregistrer l’organisation', exact: true }).click();
  expect((await conflictResponse).status()).toBe(409);
  await expect(
    page.getByRole('button', { name: 'Retirer le tag Draft', exact: true }),
  ).toBeVisible();
  for (const folderName of folderNames)
    await expect(page.getByRole('checkbox', { name: folderName, exact: true })).toBeChecked();
  await restoreConflictedOrganization(page);
  await page
    .getByRole('button', { name: 'Recharger et remplacer le brouillon', exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'Retirer le tag Draft', exact: true })).toHaveCount(
    0,
  );
  await expect(
    page.getByText('Classement rechargé. Tu peux modifier cette version.', { exact: true }),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    animations: 'disabled',
    path: testInfo.outputPath('multiple-folder-classification.png'),
    fullPage: true,
  });

  await (await openMainNavigation(page))
    .getByRole('link', { name: 'Mes cocktails', exact: true })
    .click();
  const filteredResponse = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === '/api/cocktails' &&
      url.searchParams.get('search') === prefix &&
      url.searchParams.get('folderId') === folder.id &&
      url.searchParams.get('tagId') === detail.tags[0].id
    );
  });
  await page.getByRole('searchbox', { name: 'Rechercher', exact: true }).fill(prefix);
  const mobileFilter = page.getByRole('button', { name: /^Filtres/ });
  const selectFilters = async (folderId: string, tagId?: string) => {
    if (await mobileFilter.isVisible()) {
      await mobileFilter.click();
      const panel = page.getByRole('dialog', { name: 'Filtres', exact: true });
      await panel.getByRole('combobox', { name: 'Dossier', exact: true }).selectOption(folderId);
      if (tagId) await panel.getByRole('combobox', { name: 'Tag', exact: true }).selectOption(tagId);
      await panel.getByRole('button', { name: 'Voir les résultats', exact: true }).click();
    } else {
      await page.getByRole('combobox', { name: 'Dossier', exact: true }).selectOption(folderId);
      if (tagId) await page.getByRole('combobox', { name: 'Tag', exact: true }).selectOption(tagId);
    }
  };
  await selectFilters(folder.id, detail.tags[0].id);
  const filtered = (await (await filteredResponse).json()) as {
    total: number;
    items: { id: string }[];
  };
  expect(filtered.total).toBe(1);
  expect(filtered.items[0].id).toBe(created.id);
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  const secondFilter = page.waitForResponse((r) => {
    const url = new URL(r.url());
    return (
      url.pathname === '/api/cocktails' &&
      url.searchParams.get('folderId') === folders[1].id &&
      url.searchParams.get('tagId') === detail.tags[0].id
    );
  });
  await selectFilters(folders[1].id);
  const secondList = (await (await secondFilter).json()) as {
    total: number;
    items: { id: string }[];
  };
  expect(secondList.total).toBe(1);
  expect(secondList.items[0].id).toBe(created.id);

  await openAccount(page);

  await page.getByRole('button', { name: 'Déconnexion', exact: true }).click({ delay: 1100 });
  await expect(page).toHaveURL(/\/login$/);
  const viewport = page.viewportSize()!;
  if (testInfo.project.name === 'mobile') {
    await page.setViewportSize({ width: 320, height: 568 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(568);
    // Simulate the overflow of a very short visual viewport or an error before a later retry.
    await page.locator('.login-page').evaluate(element => { element.style.paddingBottom = '400px'; });
    await page.evaluate(() => window.scrollTo(0, 100));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  }
  await page.getByLabel('Adresse email', { exact: true }).fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:4200/');
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.setViewportSize(viewport);
  await (await openMainNavigation(page))
    .getByRole('link', { name: 'Mes cocktails', exact: true })
    .click();
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();

  await page.getByRole('link', { name: /Nouveau cocktail/ }).click();
  await fillRecipeForm(page, 'New');
  const reservedResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/cocktails',
  );
  await page.getByRole('button', { name: 'Créer le cocktail', exact: true }).click();
  const reserved = await reservedResponse;
  expect(reserved.status()).toBe(201);
  expect(((await reserved.json()) as { slug: string }).slug).toBe('new-cocktail');
  await expect(page).toHaveURL('http://127.0.0.1:4200/cocktails/new-cocktail');
  await expect(page.getByRole('heading', { name: 'New', exact: true, level: 1 })).toBeVisible();
  // Populate two real catalogue pages without consuming another registration quota.
  const headers = await browserHeaders(page);
  for (let index = 0; index < 12; index++) {
    const response = await page.request.post('http://127.0.0.1:3000/api/cocktails', {
      headers,
      data: {
        name: `Batch ${suffix} ${String(index).padStart(2, '0')}`,
        type: 'PERSONAL_CREATION',
        method: 'BUILD',
        glass: 'Coupe',
        ingredients: [
          { ingredientName: 'Fixture Gin', ingredientDefaultAbv: 40, amount: 50, unit: 'ML' },
        ],
        steps: ['Préparer la fixture.'],
      },
    });
    expect(response.status()).toBe(201);
  }
  await (await openMainNavigation(page))
    .getByRole('link', { name: 'Dossiers', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: collectionName, exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    animations: 'disabled',
    path: testInfo.outputPath('folders-index.png'),
    fullPage: true,
  });
  await page.getByLabel('Rechercher un dossier', { exact: true }).fill(folderNames[0]);
  const searchedFolders = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === '/api/folders/browse' &&
      new URL(r.url()).searchParams.get('search') === folderNames[0],
  );
  await page.getByRole('button', { name: 'Rechercher', exact: true }).click();
  expect(((await (await searchedFolders).json()) as { total: number }).total).toBe(1);
  await page.getByLabel('Rechercher un dossier', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Rechercher', exact: true }).click();
  await page
    .locator('.folder-card')
    .filter({ has: page.getByRole('heading', { name: collectionName, exact: true }) })
    .click();
  await expect(
    page.getByRole('heading', { name: collectionName, level: 1, exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Ajouter des cocktails', exact: true }).click();
  const firstCandidate = `Batch ${suffix} 00`;
  await page.getByRole('checkbox', { name: firstCandidate, exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('checkbox', { name: firstCandidate, exact: true })).toBeChecked();
  await page
    .getByRole('navigation', { name: 'Pagination des recettes disponibles' })
    .getByRole('button', { name: 'Suivant', exact: true })
    .click();
  await page.getByRole('checkbox', { name: 'New', exact: true }).check();
  await page.getByRole('checkbox', { name, exact: true }).check();
  await expect(
    page.locator('app-folder-cocktail-picker').getByText('3 sélectionné(s)', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Pagination des recettes disponibles' })
    .getByRole('button', { name: 'Précédent', exact: true })
    .click();
  await expect(page.getByRole('checkbox', { name: firstCandidate, exact: true })).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  const batchResponse = page.waitForResponse(
    (r) =>
      r.request().method() === 'POST' &&
      new URL(r.url()).pathname === `/api/folders/${collection.id}/cocktails`,
  );
  await page.getByRole('button', { name: 'Ajouter la sélection', exact: true }).click();
  const batch = await (await batchResponse).json() as { added: number; versions: { cocktailId: string; organizationVersion: number }[] };
  expect(batch.added).toBe(3);
  expect(batch.versions).toHaveLength(3);
  expect(new Set(batch.versions.map((item) => item.cocktailId)).size).toBe(3);
  expect(batch.versions.every((item) => Number.isInteger(item.organizationVersion) && item.organizationVersion > 0)).toBe(true);
  const members = page.getByLabel('Recettes du dossier', { exact: true });
  await expect(members.getByRole('link', { name, exact: true })).toBeVisible();
  await expect(members.getByRole('link', { name: 'New', exact: true })).toBeVisible();
  const removeResponse = page.waitForResponse(
    (r) =>
      r.request().method() === 'DELETE' &&
      new URL(r.url()).pathname === `/api/folders/${collection.id}/cocktails/${created.id}`,
  );
  await members.getByRole('button', { name: `Retirer ${name} de ce dossier`, exact: true }).click();
  const removal = await removeResponse;
  const removedBody = await removal.json() as { removed: number; versions: { cocktailId: string; organizationVersion: number }[] };
  expect(removedBody).toEqual({ removed: 1, versions: [{ cocktailId: created.id, organizationVersion: Number(new URL(removal.url()).searchParams.get('expectedVersion')) + 1 }] });
  await expect(members.getByRole('link', { name, exact: true })).toHaveCount(0);
  const afterRemove = await page.request.get(
    `http://127.0.0.1:3000/api/cocktails/${created.slug}`,
    { headers },
  );
  expect(afterRemove.status()).toBe(200);
  const retained = (await afterRemove.json()) as {
    folders: { id: string }[];
    tags: { name: string }[];
  };
  expect(retained.folders.map((f) => f.id).sort()).toEqual(folders.map((f) => f.id).sort());
  expect(retained.tags.map((t) => t.name)).toEqual([tagName]);
  await page
    .getByRole('navigation', { name: 'Pagination des recettes disponibles' })
    .getByRole('button', { name: 'Suivant', exact: true })
    .click();
  await page.getByRole('checkbox', { name, exact: true }).check();
  const readdResponse = page.waitForResponse(
    (r) =>
      r.request().method() === 'POST' &&
      new URL(r.url()).pathname === `/api/folders/${collection.id}/cocktails`,
  );
  await page.getByRole('button', { name: 'Ajouter la sélection', exact: true }).click();
  const readded = await (await readdResponse).json() as { added: number; versions: { cocktailId: string; organizationVersion: number }[] };
  expect(readded).toEqual({ added: 1, versions: [{ cocktailId: created.id, organizationVersion: removedBody.versions[0].organizationVersion + 1 }] });
  await expect(members.getByRole('link', { name, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Fermer la sélection', exact: true }).click();
  const renamedName = `${collectionName} renommée`;
  await page.getByLabel('Nom du dossier', { exact: true }).fill(renamedName);
  const renameResponse = page.waitForResponse(
    (r) =>
      r.request().method() === 'PATCH' &&
      new URL(r.url()).pathname === `/api/folders/${collection.id}`,
  );
  await page.getByRole('button', { name: 'Renommer', exact: true }).click();
  const renamed = await renameResponse;
  expect(renamed.status()).toBe(200);
  expect(((await renamed.json()) as { version: number }).version).toBe(1);
  await expect(
    page.getByRole('heading', { name: renamedName, level: 1, exact: true }),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    animations: 'disabled',
    path: testInfo.outputPath('folder-detail-dark.png'),
    fullPage: true,
  });
  for (const [theme, file] of [
    ['Clair', 'light'],
    ['Contraste élevé', 'contrast'],
  ]) {
    await selectDisplayTheme(page, new RegExp(`^${theme}`));
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      animations: 'disabled',
      path: testInfo.outputPath(`folder-detail-${file}.png`),
      fullPage: true,
    });
  }
  const deletedResponse = page.waitForResponse(
    (r) =>
      r.request().method() === 'DELETE' &&
      new URL(r.url()).pathname === `/api/folders/${collection.id}`,
  );
  const dialogPromise = page.waitForEvent('dialog');
  const deleteClick = page
    .getByRole('button', { name: 'Supprimer le dossier', exact: true })
    .click();
  const dialog = await dialogPromise;
  expect(dialog.message()).toContain(
    'Les cocktails, leurs tags et leurs autres dossiers seront conservés.',
  );
  await dialog.accept();
  await deleteClick;
  const deletion = await deletedResponse;
  expect(deletion.status()).toBe(200);
  expect(new URL(deletion.url()).searchParams.get('expectedVersion')).toBe('1');
  expect(new URL(deletion.url()).searchParams.get('expectedMembershipToken')).toMatch(/^[a-f0-9]{64}$/);
  await expect(page).toHaveURL('http://127.0.0.1:4200/folders');
  await expect(page.getByRole('heading', { name: renamedName, exact: true })).toHaveCount(0);
  const afterDelete = await page.request.get(
    `http://127.0.0.1:3000/api/cocktails/${created.slug}`,
    { headers },
  );
  expect(afterDelete.status()).toBe(200);
  const preserved = (await afterDelete.json()) as {
    folders: { id: string }[];
    tags: { name: string }[];
    ingredients: { amount: number }[];
  };
  expect(preserved.folders.map((f) => f.id).sort()).toEqual(folders.map((f) => f.id).sort());
  expect(preserved.tags.map((t) => t.name)).toEqual([tagName]);
  expect(preserved.ingredients[0].amount).toBe(50);
  expect(
    (
      await page.request.get('http://127.0.0.1:3000/api/cocktails/new-cocktail', { headers })
    ).status(),
  ).toBe(200);
  await page.goto(`/cocktails/${created.slug}`);
  await expect(page.locator('main input, main select, main textarea')).toHaveCount(0);
  for (const folderName of folderNames)
    await expect(page.getByRole('link', { name: folderName, exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Modifier la recette', exact: true }).click();
  await page.getByRole('button', { name: 'Modifier les dossiers et tags', exact: true }).click();
  for (const folderName of folderNames)
    await expect(page.getByRole('checkbox', { name: folderName, exact: true })).toBeChecked();
  await page.goto(`/folders/${randomUUID()}`);
  await expect(
    page.getByRole('heading', { name: 'Dossier introuvable', exact: true }),
  ).toBeVisible();

  // Exercise real cookies, server CSRF and BroadcastChannel in two live tabs.
  const rejectedName = `CSRF rejected ${suffix}`;
  const hostile = await page.request.post('http://127.0.0.1:3000/api/folders', {
    headers: { ...headers, 'X-Barbook-CSRF': 'A'.repeat(43) },
    data: { name: rejectedName },
  });
  expect(hostile.status()).toBe(403);
  const missing = await page.request.get('http://127.0.0.1:3000/api/folders/browse', {
    headers,
    params: { search: rejectedName },
  });
  expect(missing.status()).toBe(200);
  expect(((await missing.json()) as { total: number }).total).toBe(0);
  const oldCookie = (await page.context().cookies()).find(
    (entry) => entry.name === 'barbook-session-dev',
  );
  expect(oldCookie?.httpOnly).toBe(true);
  expect(oldCookie).toBeDefined();
  await page.goto('/cocktails/new');
  await fillRecipeForm(page, 'Draft before cross-tab logout');
  const secondTab = await page.context().newPage();
  try {
    await secondTab.goto('/cocktails');
    await expect(secondTab.getByRole('heading', { name, exact: true })).toBeVisible();
    await openAccount(secondTab);
    await secondTab.getByRole('button', { name: 'Déconnexion', exact: true }).click({ delay: 1100 });
    await expect(secondTab).toHaveURL(/\/login$/);
    await expect(page).toHaveURL(/\/login\?returnUrl=/);
    await expect(page.getByRole('heading', { name: 'Créer un cocktail', exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem('barbook.drafts.v1'))).toBeNull();
    // Explicit Cookie replays the credential even if the browser ever discards it.
    const replay = await page.request.get('http://127.0.0.1:3000/api/auth/me', {
      headers: { Cookie: `barbook-session-dev=${oldCookie!.value}` },
    });
    expect(replay.status()).toBe(401);
    await secondTab.getByLabel('Adresse email', { exact: true }).fill(email);
    await secondTab.getByLabel('Mot de passe', { exact: true }).fill(password);
    await expect(secondTab.getByLabel('Rester connecté', { exact: false })).not.toBeChecked();
    await secondTab.getByRole('button', { name: 'Se connecter', exact: true }).click();
    await expect(secondTab).toHaveURL('http://127.0.0.1:4200/');
    await page.goto(`/cocktails/${created.slug}`);
    await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('barbook.accessToken'))).toBeNull();
  } finally {
    await secondTab.close();
  }
  await loseCreationResponse(page, `${prefix} lost response`, fillRecipeForm, await browserHeaders(page));
  await exerciseDraftQuota(page);
  await globalLogoutJourney(page, email, password);
});

test('expired PostgreSQL session is rejected and returns to login without storing credentials', async ({
  page,
}, testInfo) => {
  acceptDraftNavigation(page);
  const registration = await page.request.post('http://127.0.0.1:3000/api/auth/register', {
    headers: { Origin: 'http://127.0.0.1:4200', 'X-Barbook-Request': '1' },
    data: {
      email: browserFixtureEmail(testInfo.project.name, 'expired'),
      displayName: 'Expiry fixture',
      password,
    },
  });
  expect(registration.status()).toBe(201);
  const auth = (await registration.json()) as { user: { id: string } };
  const cookies = await page.context().cookies();
  const cookie = cookies.find((entry) => entry.name === 'barbook-session-dev');
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe('Lax');
  expect(cookie?.expires).toBe(-1);
  await page.goto('/cocktails/new');
  const draftName = `Expiry draft ${testInfo.project.name}`;
  await fillRecipeForm(page, draftName);
  execFileSync(
    process.execPath,
    ['--import', 'tsx', 'test/expire-browser-session.ts', auth.user.id],
    {
      cwd: join(__dirname, '../../backend'),
      stdio: 'pipe',
    },
  );
  const refused = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/auth/me',
  );
  await page.goto('/cocktails');
  expect((await refused).status()).toBe(401);
  await expect(page).toHaveURL('http://127.0.0.1:4200/login?returnUrl=%2Fcocktails');
  expect(await page.evaluate(() => sessionStorage.getItem('barbook.accessToken'))).toBeNull();
  expect(await page.evaluate(() => document.cookie.includes('barbook-session-dev'))).toBe(false);
  await expect(page.getByRole('button', { name: 'Se connecter', exact: true })).toBeVisible();

  // Reconnect the same verified identity: recover explicitly without a recipe POST.
  await page.getByLabel('Adresse email', { exact: true }).fill(browserFixtureEmail(testInfo.project.name, 'expired'));
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:4200/cocktails');
  await page.getByRole('link', { name: /Nouveau cocktail/ }).click();
  await page.getByRole('button', { name: 'Restaurer le brouillon', exact: true }).click();
  await expect(page.getByRole('textbox', { name: /^Nom \*/ })).toHaveValue(draftName);
  await expect(page.getByRole('spinbutton', { name: /^Quantité/ })).toHaveValue('5');
  await openAccount(page);
  await page.getByRole('button', { name: 'Déconnexion', exact: true }).click({ delay: 1100 });
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => sessionStorage.getItem('barbook.drafts.v1'))).toBeNull();
  await page.goto('/login?returnUrl=%2Fcocktails');

  // Cookies remain available while both Web Storage getters are forbidden.
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    for (const name of ['localStorage', 'sessionStorage']) {
      Object.defineProperty(window, name, {
        configurable: true,
        get: () => { throw new DOMException('Blocked fixture storage', 'SecurityError'); },
      });
    }
  });
  await page.reload();
  await page.getByLabel('Adresse email', { exact: true }).fill(
    browserFixtureEmail(testInfo.project.name, 'expired'),
  );
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:4200/cocktails');
  await selectDisplayTheme(page, /^Clair/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page).toHaveURL('http://127.0.0.1:4200/cocktails');
  await expect(page.getByRole('button', { name: 'Déconnexion', exact: true })).toBeHidden();
  // A fresh bootstrap uses the HttpOnly cookie, without restoring a persisted theme.
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('link', { name: /Nouveau cocktail/ }).click();
  await page.getByRole('textbox', { name: /^Nom \*/ }).fill('Memory only');
  await expect(page.getByText('Stockage navigateur indisponible ou saturé.', { exact: false })).toBeVisible();
  await openAccount(page);
  await page.getByRole('button', { name: 'Déconnexion', exact: true }).click({ delay: 1100 });
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText('Le navigateur refuse l’effacement des brouillons enregistrés.', { exact: false })).toBeVisible();
  expect(errors).toEqual([]);
});
