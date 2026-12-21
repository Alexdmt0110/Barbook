import { Page } from '@playwright/test';

function menuButton(page: Page) {
  return page.getByRole('button', { name: 'Menu de navigation', exact: true });
}

export async function openMainNavigation(page: Page) {
  const menu = menuButton(page);
  if (await menu.isVisible() && (await menu.getAttribute('aria-expanded')) !== 'true') {
    await menu.click();
  }
  return page.getByRole('navigation', { name: 'Navigation principale' });
}

export const spacesTrigger = (page: Page) => page.locator('app-spaces-panel > button');
export const accountTrigger = (page: Page) => page.locator('app-account-panel > button');

export async function openSpaces(page: Page) {
  await openMainNavigation(page);
  const trigger = spacesTrigger(page);
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
  return trigger;
}

export async function openAccount(page: Page) {
  await openMainNavigation(page);
  const trigger = accountTrigger(page);
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
  return trigger;
}

export async function closeHeaderMenu(page: Page) {
  const menu = menuButton(page);
  if (await menu.isVisible() && (await menu.getAttribute('aria-expanded')) === 'true') {
    await menu.click();
  }
}

export async function selectDisplayTheme(page: Page, name: RegExp) {
  const spacesWereOpen = (await spacesTrigger(page).getAttribute('aria-expanded')) === 'true';
  await openAccount(page);
  await page.getByRole('button', { name: /Thème d’affichage/ }).click();
  await page.getByRole('dialog', { name: 'Choisir le thème d’affichage' })
    .getByRole('button', { name }).click();
  await page.getByRole('button', { name: 'Fermer le panneau utilisateur' }).click();
  if (spacesWereOpen) await openSpaces(page);
  else await closeHeaderMenu(page);
}
