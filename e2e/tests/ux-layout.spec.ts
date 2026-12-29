import { openMainNavigation, closeHeaderMenu } from '../fixtures/main-navigation';
import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

interface Actor { user: { id: string }; workspaceId: string; csrfToken: string; credential: string }
for (const theme of ['light', 'dark']) {
  test(`layout reference ${theme}`, async ({ page }, info) => {
    await page.context().setExtraHTTPHeaders({ 'X-Forwarded-For': `192.0.2.${(info.project.name === 'mobile' ? 150 : 140) + (theme === 'dark' ? 1 : 0)}` });
    const actor = JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', 'test/create-browser-edit-actor.ts'], {
      cwd: join(__dirname, '../../backend'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    })) as Actor;
    await page.context().addCookies([{ name: 'barbook-session-dev', value: actor.credential, url: 'http://127.0.0.1', httpOnly: true, sameSite: 'Lax' }]);
    const headers = { Origin: 'http://127.0.0.1:4200', 'X-Barbook-Request': '1', 'X-Barbook-CSRF': actor.csrfToken, 'X-Barbook-Expected-User': actor.user.id, 'X-Barbook-Expected-Workspace': actor.workspaceId };
    const name = `Recette de référence aux agrumes et aux épices ${randomUUID()}`;
    const response = await page.request.post('http://127.0.0.1:3000/api/cocktails', { headers, data: { name, type: 'PERSONAL_CREATION', method: 'SHAKER', glass: 'Coupe', ingredients: [{ ingredientName: 'Gin', ingredientDefaultAbv: 40, amount: 50, unit: 'ML' }], steps: ['Shaker puis filtrer.'] } });
    expect(response.status()).toBe(201);
    const recipe = await response.json() as {slug:string};
    await page.addInitScript((value: string) => localStorage.setItem('barbook.theme', value), theme);
    const widths = info.project.name === 'mobile' ? [320, 360, 390] : [768, 1024, 1440, 1920, 2560, 3440];
    for (const width of widths) {
      await page.setViewportSize({width, height: 900});
      for (const [label, path] of [['home','/'],['library','/cocktails'],['folders','/folders'],['detail',`/cocktails/${recipe.slug}`]]) {
        await page.goto(path);
        await expect(page.locator('main h1')).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        if (label === 'library') await expect(page.getByRole('heading', {name, exact:true})).toBeVisible();
        if (label === 'library' && width <= 390) {
          const filters = page.getByRole('button', { name: 'Filtres', exact: true });
          await expect(page.locator('#cocktail-type-filter')).toBeHidden();
          await filters.click();
          const sheet = page.getByRole('dialog', { name: 'Filtres', exact: true });
          await sheet.getByLabel('Type', { exact: true }).selectOption('PERSONAL_CREATION');
          await page.keyboard.press('Escape');
          await expect(filters).toBeFocused();
          await filters.click();
          await expect(sheet.getByLabel('Type', { exact: true })).toHaveValue('');
          await sheet.getByLabel('Type', { exact: true }).selectOption('PERSONAL_CREATION');
          await sheet.getByRole('button', { name: 'Voir les résultats', exact: true }).click();
          const applied = page.getByRole('button', { name: 'Retirer le filtre Type : Création' });
          await expect(applied).toBeVisible();
          await applied.click();
          await expect(applied).toHaveCount(0);
        }
        if (label === 'detail') {
          await expect(page.getByRole('heading', {name, exact:true})).toBeVisible();
          await expect(page.locator('main input, main select, main textarea')).toHaveCount(0);
          const actions = page.getByRole('navigation', {name:'Actions de la recette',exact:true});
          await expect(actions.getByRole('link', {name:'Modifier la recette',exact:true})).toBeVisible();
          await expect(actions.getByRole('link', {name:'Mettre en corbeille',exact:true})).toBeVisible();
          const bounds = (await actions.boundingBox())!;
          expect(bounds.x).toBeGreaterThanOrEqual(0);
          expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        if (width >= 1440) {
          const content = page.locator('.home-page, .cocktails-page, .folders-page, .detail-page');
          expect((await content.boundingBox())!.width).toBeGreaterThan(width * 0.9);
        }
        if (label === 'home') {
          await expect(page.getByRole('article', { name })).toBeVisible();
          await expect(page.getByRole('heading', { name: 'Ingrédients', exact: true })).toBeVisible();
          if (info.project.name === 'mobile') {
            const menu = page.getByRole('button', { name: 'Menu de navigation', exact: true });
            const nav = page.getByRole('navigation', { name: 'Navigation principale' });
            await expect(nav).toBeHidden();
            await expect(page.getByRole('button', { name: 'Compte et sécurité', exact: true })).toBeHidden();
            await expect(page.getByRole('button', { name: 'Espaces', exact: true })).toBeHidden();
            expect((await page.locator('main h1').boundingBox())!.y).toBeLessThan(210);
            await menu.focus();
            await page.keyboard.press('Enter');
            await expect(menu).toHaveAttribute('aria-expanded', 'true');
            await expect(nav.getByRole('link')).toHaveCount(4);
            await expect(nav.getByRole('link', {name:'Accueil',exact:true})).toHaveAttribute('aria-current', 'page');
            const drawer = page.getByRole('dialog', { name: 'Menu Barbook' });
            const spaces = drawer.getByRole('button', { name: 'Espaces', exact: true });
            await spaces.click();
            await expect(nav).toBeHidden();
            const spacePanel = drawer.getByRole('region', { name: 'Espaces', exact: true });
            await expect(spacePanel.getByRole('button', { name: 'Personnel · privé' })).toBeVisible();
            await expect(drawer.getByRole('button', { name: 'Compte et sécurité', exact: true })).toBeHidden();
            const drawerBounds = (await drawer.boundingBox())!;
            const spaceBounds = (await spacePanel.boundingBox())!;
            expect(drawerBounds.width).toBeLessThan(width);
            expect(spaceBounds.x).toBeGreaterThanOrEqual(drawerBounds.x);
            expect(spaceBounds.x + spaceBounds.width).toBeLessThanOrEqual(width);
            await spacePanel.getByRole('button', { name: '← Retour', exact: true }).click();
            await expect(spaces).toBeFocused();
            await expect(nav).toBeVisible();
            await spaces.click();
            await expect(spacePanel).toBeVisible();
            await spacePanel.getByRole('button', { name: 'Fermer la navigation', exact: true }).click();
            await expect(menu).toBeFocused();
            await menu.click();
            await page.keyboard.press('Escape');
            await expect(menu).toBeFocused();
            await expect(nav).toBeHidden();
            await menu.click();
            await nav.getByRole('link', {name:'Accueil',exact:true}).click();
            await expect(nav).toBeHidden();
          }
          await openMainNavigation(page);
          const trigger = page.getByRole('button', {name:'Compte et sécurité',exact:true});
          await trigger.focus(); await page.keyboard.press('Enter');
          const panel = page.getByRole('region', {name:'Compte et sécurité',exact:true});
          await expect(panel).toBeVisible();
          if (width <= 900) await expect(page.getByRole('navigation', {name:'Navigation principale'})).toBeHidden();
          await expect(panel.getByRole('button', {name:'Déconnexion',exact:true})).toBeVisible();
          await expect(panel.getByRole('button', {name:'Espaces',exact:true})).toHaveCount(0);
          await panel.getByRole('button', { name: 'Modifier le nom', exact: true }).click();
          await panel.getByRole('textbox', { name: 'Nom affiché', exact: true }).fill('Carnet de test');
          await panel.getByRole('button', { name: 'Enregistrer', exact: true }).click();
          await expect(panel.getByText('Carnet de test', { exact: true })).toBeVisible();
          await expect(panel.getByRole('textbox', { name: 'Nom affiché', exact: true })).toHaveCount(0);
          await panel.getByRole('button', { name: 'Déconnexion', exact: true }).click();
          await expect(panel).toBeVisible();
          const bounds = (await panel.boundingBox())!;
          expect(bounds.x).toBeGreaterThanOrEqual(0);
          expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
          expect(bounds.y + bounds.height).toBeLessThanOrEqual(900);
          await page.screenshot({path:info.outputPath(`account-${theme}-${width}.png`),animations:'disabled'});
          await page.keyboard.press('Escape');
          await expect(trigger).toBeFocused();
          await expect(page.getByRole('button', {name:'Déconnecter tous les appareils',exact:true})).toBeHidden();
          await closeHeaderMenu(page);
        }
        await page.screenshot({path:info.outputPath(`${label}-${theme}-${width}.png`),fullPage:true,animations:'disabled'});
      }
    }
  });
}
