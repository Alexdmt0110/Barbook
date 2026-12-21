import { Page } from '@playwright/test';

export async function openMainNavigation(page: Page) {
  const menu = page.getByRole('button', { name: 'Menu de navigation', exact: true });
  if (await menu.isVisible() && (await menu.getAttribute('aria-expanded')) !== 'true') {
    await menu.click();
  }
  return page.getByRole('navigation', { name: 'Navigation principale' });
}
