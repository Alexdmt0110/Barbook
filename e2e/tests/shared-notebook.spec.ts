import { openMainNavigation } from '../fixtures/main-navigation';
import { acceptDraftNavigation, exerciseDraftQuota, loseCreationResponse } from '../fixtures/draft-journeys';
import { expect, Page, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

interface Actor { user: { id: string; email: string }; workspaceId: string; csrfToken: string; credential: string }
interface Fixture { owner: Actor; member: Actor; bar: { id: string; name: string } }
const headers = (a: Actor) => ({ Origin: 'http://127.0.0.1:4200', 'X-Barbook-Request': '1', 'X-Barbook-CSRF': a.csrfToken, 'X-Barbook-Expected-User': a.user.id, 'X-Barbook-Expected-Workspace': a.workspaceId });
function fixture(): Fixture { return JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', 'test/create-browser-bar-fixture.ts'], { cwd: join(__dirname, '../../backend'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })) as Fixture; }
async function use(page: Page, a: Actor, ip: number) {
  await page.context().setExtraHTTPHeaders({ 'X-Forwarded-For': `192.0.2.${ip}` });
  await page.context().addCookies([{ name: 'barbook-session-dev', value: a.credential, url: 'http://127.0.0.1', httpOnly: true, sameSite: 'Lax' }]);
}
async function openBar(page: Page, bar: Fixture['bar']) {
  await page.goto('/cocktails');
  const trigger = page.getByRole('button', { name: 'Compte et sécurité', exact: true });
  await trigger.click();
  await page.getByRole('button', { name: bar.name, exact: true }).click();
  await expect((await openMainNavigation(page)).getByRole('link',{name:'Carnet Bar',exact:true})).toBeVisible();
  await expect(page.getByRole('button', { name: 'Compte et sécurité', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('[aria-label="Espace actif"]')).toContainText(bar.name);
  const brand = (await page.locator('.brand').boundingBox())!;
  const profile = (await trigger.boundingBox())!;
  expect(brand.x + brand.width).toBeLessThanOrEqual(profile.x);
}
async function fill(page: Page, name: string) {
  await page.getByRole('textbox', { name: /^Nom \*/ }).fill(name);
  await page.getByRole('textbox', { name: /^Verre/ }).fill('Coupe');
  await page.getByRole('combobox', { name: /^Ingrédient/ }).fill('Gin partagé');
  await page.getByRole('combobox', { name: /^Unité/ }).selectOption('CL');
  await page.getByRole('spinbutton', { name: /^Quantité/ }).fill('5');
  await page.getByRole('spinbutton', { name: /^Degré alcoolique/ }).fill('40');
  await page.getByRole('textbox', { name: /Étape\s+1/ }).fill('Shaker puis filtrer.');
}

test('two accounts select Bar from profile, share create/edit and keep Personnel isolated', async ({ page, browser }, info) => {
  const f = fixture();
  const second = await browser.newContext({ viewport: info.project.use.viewport, isMobile: info.project.name === 'mobile', hasTouch: info.project.name === 'mobile', recordVideo: { dir: info.outputPath('member-video') } });
  const member = await second.newPage();
  try {
    await use(page, f.owner, info.project.name === 'mobile' ? 182 : 180);
    await use(member, f.member, info.project.name === 'mobile' ? 183 : 181);
    await openBar(page, f.bar);
    await page.goto('/cocktails/new');
    const name = `Recette Bar ${randomUUID().slice(0, 8)}`;
    await fill(page, name);
    const created = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith(`/workspaces/${f.bar.id}/cocktails`));
    await page.getByRole('button', { name: 'Créer le cocktail', exact: true }).click();
    expect((await created).status()).toBe(201);
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
    const detailUrl = page.url();
    await expect(page.getByRole('link', { name: 'Mettre en corbeille', exact: true })).toHaveCount(0);
    await expect(page.locator('main input, main select, main textarea')).toHaveCount(0);
    await openBar(member, f.bar);
    await expect(member.getByRole('heading', { name, exact: true })).toBeVisible();
    await member.getByRole('heading', { name, exact: true }).click();
    await member.getByRole('link', { name: 'Modifier la recette', exact: true }).click();
    await member.getByRole('textbox', { name: 'Notes', exact: true }).fill('Modifié par Maël');
    await member.getByRole('button', { name: 'Enregistrer la recette', exact: true }).click();
    await expect(member.getByText('Recette enregistrée.', { exact: true })).toBeVisible();
    await page.goto(detailUrl);
    await expect(page.getByText('Modifié par Maël', { exact: true })).toBeVisible();
    for (const theme of ['light', 'dark']) {
      const themeButton = page.getByRole('button', { name: /^Thème d’affichage :/ });
      // Use the existing theme control's options, keeping preference independent of workspace.
      await themeButton.click();
      await page.getByRole('button', { name: theme === 'light' ? /^Clair/ : /^Sombre/ }).click();
      await page.getByRole('button', { name: 'Compte et sécurité', exact: true }).click();
      await expect(page.getByRole('button', { name: f.bar.name, exact: true })).toBeVisible();
      await expect(page.getByText('Chargement des Bars…', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Déconnecter tous les appareils', exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath(`bar-profile-${theme}.png`), fullPage: true });
      await page.keyboard.press('Escape');
    }
    await member.getByRole('button', { name: 'Compte et sécurité', exact: true }).click();
    await member.getByRole('button', { name: 'Personnel · privé', exact: true }).click();
    await member.keyboard.press('Escape');
    await expect(member.getByRole('heading', { name, exact: true })).toHaveCount(0);
    await expect((await openMainNavigation(member)).getByRole('link',{name:'Mes cocktails',exact:true})).toBeVisible();
    const privateList = await member.request.get('http://127.0.0.1:3000/api/cocktails', { headers: headers(f.member) });
    expect(privateList.status()).toBe(200);
    expect((await privateList.json() as { total: number }).total).toBe(0);
  } finally { await second.close(); }
});

test('Bar drafts survive refresh, keep original access intention and are purged on explicit workspace change', async ({ page }, info) => {
  const f = fixture();
  await use(page, f.member, info.project.name === 'mobile' ? 185 : 184);
  await openBar(page, f.bar);
  await page.goto('/cocktails/new');
  await fill(page, 'Brouillon partagé conservé');
  page.on('dialog', dialog => void dialog.accept());
  await page.reload();
  await page.getByRole('button', { name: 'Restaurer le brouillon', exact: true }).click();
  await expect(page.getByRole('textbox', { name: /^Nom \*/ })).toHaveValue('Brouillon partagé conservé');
  execFileSync(process.execPath, ['--import', 'tsx', 'test/expire-browser-session.ts', f.member.user.id], { cwd: join(__dirname, '../../backend'), stdio: 'pipe' });
  let personalReads = 0;
  const observe = (request: { url(): string }) => { if (new URL(request.url()).pathname === '/api/cocktails') personalReads++; };
  page.on('request', observe);
  await page.goto('/cocktails');
  await expect(page).toHaveURL('http://127.0.0.1:4200/login?returnUrl=%2Fcocktails');
  await page.getByLabel('Adresse email', { exact: true }).fill(f.member.user.email);
  await page.getByLabel('Mot de passe', { exact: true }).fill('Synthetic Bar fixture password 42!');
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click();
  await expect(page).toHaveURL('http://127.0.0.1:4200/cocktails');
  await expect(page.locator('[aria-label="Espace actif"]')).toContainText(f.bar.name);
  await page.getByRole('link', { name: /Nouveau cocktail/ }).click();
  await page.getByRole('button', { name: 'Restaurer le brouillon', exact: true }).click();
  await expect(page.getByRole('textbox', { name: /^Nom \*/ })).toHaveValue('Brouillon partagé conservé');
  expect(personalReads).toBe(0);
  page.off('request', observe);
  const revoke = await page.request.post(`http://127.0.0.1:3000/api/workspaces/${f.bar.id}/members/${f.member.user.id}/revoke`, { headers: { ...headers(f.owner), Cookie: `barbook-session-dev=${f.owner.credential}` }, data: { expectedAccessVersion: 0 } });
  expect(revoke.status()).toBe(200);
  const readd = await page.request.post(`http://127.0.0.1:3000/api/workspaces/${f.bar.id}/members`, { headers: { ...headers(f.owner), Cookie: `barbook-session-dev=${f.owner.credential}` }, data: { email: f.member.user.email, expectedAccessVersion: 1 } });
  expect(readd.status()).toBe(200);
  await page.reload();
  await page.getByRole('button', { name: 'Restaurer le brouillon', exact: true }).click();
  await expect(page.getByText('Le brouillon est conservé, mais son envoi est bloqué.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Créer le cocktail', exact: true })).toBeDisabled();
  await page.screenshot({ path: info.outputPath('bar-conflicted-draft.png'), fullPage: true });
  await page.getByRole('button', { name: 'Compte et sécurité', exact: true }).click();
  await page.getByRole('button', { name: 'Personnel · privé', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.goto('/cocktails/new');
  await expect(page.getByRole('button', { name: 'Restaurer le brouillon', exact: true })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /^Nom \*/ })).toHaveValue('');
});

test('OWNER manages existing-account membership and revocation blocks a member with an open recipe draft', async ({ page, browser }, info) => {
  const f = fixture();
  const second = await browser.newContext({ viewport: info.project.use.viewport, isMobile: info.project.name === 'mobile', hasTouch: info.project.name === 'mobile', recordVideo: { dir: info.outputPath('member-video') } });
  const member = await second.newPage();
  try {
    await use(page, f.owner, info.project.name === 'mobile' ? 188 : 186);
    await use(member, f.member, info.project.name === 'mobile' ? 189 : 187);
    await openBar(member, f.bar);
    await member.getByRole('button', { name: 'Compte et sécurité', exact: true }).click();
    await expect(member.getByRole('button', { name: 'Gérer les membres', exact: true })).toHaveCount(0);
    await member.getByRole('button', { name: 'Fermer le panneau utilisateur', exact: true }).click();
    await member.goto('/cocktails/new');
    await fill(member, 'Intention du membre avant révocation');
    await openBar(page, f.bar);
    await page.getByRole('button', { name: 'Compte et sécurité', exact: true }).click();
    await page.getByRole('button', { name: 'Gérer les membres', exact: true }).click();
    await expect(page.getByText(f.member.user.email, { exact: false })).toBeVisible();
    await page.screenshot({ path: info.outputPath('owner-members.png'), fullPage: true });
    page.once('dialog', dialog => void dialog.accept());
    await page.getByRole('button', { name: `Retirer ${f.member.user.email}`, exact: true }).click();
    await expect(page.getByText('Action confirmée. Actualise les membres et les droits avant une autre action.', { exact: true })).toBeVisible();
    await member.getByRole('button', { name: 'Créer le cocktail', exact: true }).click();
    await expect(member.getByText('L’accès au Bar n’est plus confirmé. Choisis un espace autorisé.', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Vérifier les membres et les droits', exact: true }).click();
    await expect(page.getByRole('button', { name: `Retirer ${f.member.user.email}`, exact: true })).toHaveCount(0);
    const email = page.getByRole('textbox', { name: 'Email du membre existant', exact: true });
    await email.fill(f.member.user.email);
    for (const theme of ['light', 'dark']) {
      await page.getByRole('button', { name: /^Thème d’affichage :/ }).click();
      await page.getByRole('button', { name: theme === 'light' ? /^Clair/ : /^Sombre/ }).click();
      await page.getByRole('button', { name: 'Ajouter le membre', exact: true }).scrollIntoViewIfNeeded();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: info.outputPath(`owner-form-${theme}.png`), fullPage: true });
    }
    await page.getByRole('button', { name: 'Ajouter le membre', exact: true }).click();
    await expect(page.getByText('Action confirmée. Actualise les membres et les droits avant une autre action.', { exact: true })).toBeVisible();
    const list = await page.request.get(`http://127.0.0.1:3000/api/workspaces/${f.bar.id}/cocktails`, { headers: headers(f.owner) });
    expect(list.status()).toBe(200);
    expect((await list.json() as { total: number }).total).toBe(0);
  } finally { await second.close(); }
});


test('shared creation committed before a lost HTTP response is never blindly replayed', async ({ page }, info) => {
  const f = fixture();
  await use(page, f.member, info.project.name === 'mobile' ? 191 : 190);
  await openBar(page, f.bar);
  acceptDraftNavigation(page);
  await loseCreationResponse(page, `Réponse Bar perdue ${randomUUID().slice(0, 8)}`, fill, headers(f.member), `/api/workspaces/${f.bar.id}/cocktails`);
  await exerciseDraftQuota(page, 'Carnet Bar');
});


test('a late competing Bar creation gives a precise conflict and preserves form and draft', async ({ page }, info) => {
  const f = fixture();
  await use(page, f.member, info.project.name === 'mobile' ? 229 : 228);
  await openBar(page, f.bar);
  await page.goto('/cocktails/new');
  const name = `Concurrent ${randomUUID().slice(0, 8)}`;
  await fill(page, name);
  await expect(page.locator('#create-name-availability')).toContainText('disponible pour le moment');
  // A real second account commits after a successful advisory check and completed form.
  const winner = await page.request.post(`http://127.0.0.1:3000/api/workspaces/${f.bar.id}/cocktails`, {
    headers: { ...headers(f.owner), Cookie: `barbook-session-dev=${f.owner.credential}` },
    data: { name, type: 'PERSONAL_CREATION', method: 'SHAKER', glass: 'Coupe',
      ingredients: [{ ingredientName: 'Gin partagé', ingredientDefaultAbv: 40, amount: 50, unit: 'ML' }],
      steps: ['Shaker puis filtrer.'], expectedAccessVersion: 0 },
  });
  expect(winner.status(), await winner.text()).toBe(201);
  let submissions = 0;
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith(`/workspaces/${f.bar.id}/cocktails`)) submissions++;
  });
  const conflict = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith(`/workspaces/${f.bar.id}/cocktails`));
  await page.getByRole('button', { name: 'Créer le cocktail', exact: true }).click();
  const response = await conflict;
  expect(response.status()).toBe(409);
  expect(await response.json()).toMatchObject({ code: 'COCKTAIL_NAME_TAKEN' });
  const message = 'Un cocktail portant ce nom existe déjà dans cet espace, éventuellement dans la corbeille. Ta saisie est conservée.';
  await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
  await expect(page.getByRole('textbox', { name: /^Nom \*/ })).toHaveValue(name);
  await expect(page.getByRole('combobox', { name: /^Ingrédient/ })).toHaveValue('Gin partagé');
  for (const theme of ['light', 'dark']) {
    await page.getByRole('button', { name: /^Thème d’affichage :/ }).click();
    await page.getByRole('button', { name: theme === 'light' ? /^Clair/ : /^Sombre/ }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`name-conflict-${theme}.png`), fullPage: true });
  }
  expect(submissions).toBe(1);
  page.on('dialog', dialog => void dialog.accept());
  await page.reload();
  await page.getByRole('button', { name: 'Restaurer le brouillon', exact: true }).click();
  await expect(page.getByRole('textbox', { name: /^Nom \*/ })).toHaveValue(name);
  await expect(page.getByRole('combobox', { name: /^Ingrédient/ })).toHaveValue('Gin partagé');
  expect(submissions).toBe(1);
});


test('name preflight handles self, rename conflicts, reserved URLs and an unavailable advisory service', async ({ page }, info) => {
  const f = fixture();
  await use(page, f.member, info.project.name === 'mobile' ? 233 : 232);
  acceptDraftNavigation(page);
  const initial = `Initial ${randomUUID().slice(0,8)}`;
  const taken = `Taken ${randomUUID().slice(0,8)}`;
  const make = async (name: string) => {
    const response = await page.request.post(`http://127.0.0.1:3000/api/workspaces/${f.bar.id}/cocktails`, {
      headers: {...headers(f.owner),Cookie:`barbook-session-dev=${f.owner.credential}`},
      data:{name,type:'PERSONAL_CREATION',method:'SHAKER',glass:'Coupe',ingredients:[{ingredientName:'Gin partagé',ingredientDefaultAbv:40,amount:50,unit:'ML'}],steps:['Shaker puis filtrer.'],expectedAccessVersion:0},
    });
    expect(response.status(),await response.text()).toBe(201);
    return await response.json() as {id:string;slug:string};
  };
  const original = await make(initial); await make(taken);
  await openBar(page,f.bar);
  await page.goto(`/cocktails/id/${original.id}/edit`);
  await expect(page.locator('#edit-name-availability')).toContainText('disponible pour le moment');
  const name = page.getByRole('textbox',{name:/^Nom \*/});
  await name.fill(taken);
  await expect(page.locator('#edit-name-availability')).toContainText('déjà utilisé');
  await expect(name).toHaveAttribute('aria-invalid','true');
  await expect(name).toHaveAttribute('aria-describedby','edit-name-availability');
  const failed = page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().endsWith(`/cocktails/id/${original.id}/content`));
  await page.getByRole('button',{name:'Enregistrer la recette',exact:true}).focus(); await page.keyboard.press('Enter');
  expect((await failed).status()).toBe(409);
  await expect(name).toHaveValue(taken);
  for(const theme of ['light','dark']) {
    await page.getByRole('button',{name:/^Thème d’affichage :/}).click();
    await page.getByRole('button',{name:theme==='light'?/^Clair/:/^Sombre/}).click();
    await name.locator('..').screenshot({path:info.outputPath(`edit-name-preflight-${theme}.png`)});
  }
  await name.fill(`Changed ${randomUUID().slice(0,8)}`);
  await expect(page.locator('#edit-name-availability')).toContainText('disponible pour le moment');
  const saved = page.waitForResponse(r=>r.request().method()==='PUT'&&r.url().endsWith(`/cocktails/id/${original.id}/content`));
  await page.getByRole('button',{name:'Enregistrer la recette',exact:true}).click();
  const savedResponse=await saved;
  expect(savedResponse.status()).toBe(200);
  expect(savedResponse.request().postDataJSON().expectedContentVersion).toBe(0);
  expect(await savedResponse.json()).toMatchObject({slug:original.slug,contentVersion:1});
  await expect(page.getByText('Recette enregistrée.',{exact:true})).toBeVisible();
  await page.goto('/cocktails/new');
  await page.getByRole('textbox',{name:/^Nom \*/}).fill(initial);
  await expect(page.locator('#create-name-availability')).toContainText('adresse associée à ce nom est réservée');
  await page.getByRole('textbox',{name:/^Nom \*/}).fill(taken);
  await expect(page.locator('#create-name-availability')).toContainText('30 jours');
  for(const theme of ['light','dark']) {
    await page.getByRole('button',{name:/^Thème d’affichage :/}).click();
    await page.getByRole('button',{name:theme==='light'?/^Clair/:/^Sombre/}).click();
    await page.getByRole('textbox',{name:/^Nom \*/}).locator('..').screenshot({path:info.outputPath(`create-name-preflight-${theme}.png`)});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }
  await page.route(url=>url.pathname.endsWith('/cocktail-name-availability'),route=>route.abort('failed'));
  const explicit = `Unknown ${randomUUID().slice(0,8)}`;
  await fill(page,explicit);
  await expect(page.locator('#create-name-availability')).toContainText('impossible à vérifier');
  await expect(page.getByRole('button',{name:'Créer le cocktail',exact:true})).toBeEnabled();
  const created=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith(`/workspaces/${f.bar.id}/cocktails`));
  await page.getByRole('button',{name:'Créer le cocktail',exact:true}).focus(); await page.keyboard.press('Enter');
  expect((await created).status()).toBe(201);
  await expect(page.getByRole('heading',{name:explicit,exact:true})).toBeVisible();
});
