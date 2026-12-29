import { expect, Page } from '@playwright/test';

function menuButton(page: Page) {
  return page.getByRole('button', { name: 'Menu de navigation', exact: true });
}

export async function openMainNavigation(page: Page) {
  await expect(page.locator('.app-header')).toBeVisible();
  const menu = menuButton(page);
  const navigation = page.getByRole('navigation', { name: 'Navigation principale' });
  if (await menu.isVisible()) {
    if ((await menu.getAttribute('aria-expanded')) !== 'true') await menu.click();
    else if (!(await navigation.isVisible())) await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
  }
  await expect(navigation).toBeVisible();
  return navigation;
}

export const spacesTrigger = (page: Page) => page.locator('app-spaces-panel > button');
export const accountTrigger = (page: Page) => page.locator('app-account-panel > button');

export async function openSpaces(page: Page) {
  await expect(page.locator('.app-header')).toBeVisible();
  const trigger = spacesTrigger(page);
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') {
    await openMainNavigation(page);
    await trigger.click();
  }
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('region', { name: 'Espaces', exact: true })).toBeVisible();
  return trigger;
}

export async function openAccount(page: Page) {
  await expect(page.locator('.app-header')).toBeVisible();
  const trigger = accountTrigger(page);
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') {
    await openMainNavigation(page);
    await trigger.click();
  }
  return trigger;
}

export async function closeHeaderMenu(page: Page) {
  const menu = menuButton(page);
  if (await menu.isVisible()) {
    if ((await menu.getAttribute('aria-expanded')) === 'true') {
      await openMainNavigation(page);
      await page.getByRole('button', { name: 'Fermer la navigation', exact: true }).click();
    }
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
  }
}

export async function selectDisplayTheme(page: Page, name: RegExp) {
  const spacesWereOpen = (await spacesTrigger(page).getAttribute('aria-expanded')) === 'true';
  await openAccount(page);
  await page.getByRole('button', { name: /Thème d’affichage/ }).click();
  await page.getByRole('dialog', { name: 'Choisir le thème d’affichage' })
    .getByRole('button', { name }).click();
  await page.getByRole('button', { name: 'Fermer le panneau utilisateur' }).click();
  await expect(accountTrigger(page)).toHaveAttribute('aria-expanded', 'false');
  if (spacesWereOpen) await openSpaces(page);
  else await closeHeaderMenu(page);
}
