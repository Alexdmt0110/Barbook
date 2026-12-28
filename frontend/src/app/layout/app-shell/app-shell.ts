import { BarAccentDirective } from '../../core/workspaces/bar-accent';
import { WorkspaceContext } from '../../core/workspaces/workspace-context';
import { SessionResume } from '../../core/auth/session-resume';
import { Component, computed, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AccountPanel } from '../account-panel/account-panel';
import { AuthService } from '../../core/auth/auth.service';
import { SpacesPanel } from '../spaces-panel/spaces-panel';

@Component({
  selector: 'app-shell',
  imports: [
    BarAccentDirective,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    SpacesPanel,
    AccountPanel,
  ],
  templateUrl: './app-shell.html',
  styleUrl: './app-shell.css',
})
export class AppShell {
  readonly authService = inject(AuthService);
  readonly workspace = inject(WorkspaceContext);
  readonly resume = inject(SessionResume);
  readonly navigationOpen = signal(false);
  private readonly menuButton = viewChild<ElementRef<HTMLButtonElement>>('menuButton');
  private readonly drawer = viewChild<ElementRef<HTMLElement>>('drawer');
  private readonly drawerClose = viewChild<ElementRef<HTMLButtonElement>>('drawerClose');
  private readonly accountPanel = viewChild(AccountPanel);
  private readonly spacesPanel = viewChild(SpacesPanel);
  readonly drawerSubviewOpen = computed(
    () => !!(this.accountPanel()?.visible() || this.spacesPanel()?.opened()),
  );
  private readonly mainContent = viewChild<ElementRef<HTMLElement>>('mainContent');

  toggleNavigation(): void {
    if (this.navigationOpen()) this.closeNavigation('menu');
    else {
      this.navigationOpen.set(true);
      requestAnimationFrame(() => this.drawerClose()?.nativeElement.focus());
    }
  }

  @HostListener('document:keydown.escape', ['$event'])
  closeDrawerOnEscape(event: Event): void {
    if (
      !this.navigationOpen() ||
      event.defaultPrevented ||
      this.accountPanel()?.visible() ||
      this.spacesPanel()?.opened()
    ) return;
    this.closeNavigation('menu');
  }

  @HostListener('window:resize')
  closeDrawerOnDesktop(): void {
    if (this.navigationOpen() && !this.menuButton()?.nativeElement.getClientRects().length) {
      this.navigationOpen.set(false);
    }
  }

  onDrawerKey(event: KeyboardEvent): void {
    if (!this.navigationOpen() || event.key !== 'Tab') return;
    const elements = Array.from(
      this.drawer()?.nativeElement.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled])',
      ) ?? [],
    ).filter((node) => node.tabIndex >= 0 && node.getClientRects().length > 0);
    const first = elements[0];
    const last = elements.at(-1);
    if (event.shiftKey && event.target === first && last) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && event.target === last && first) {
      event.preventDefault();
      first.focus();
    }
  }

  closeNavigation(focus: 'menu' | 'main'): void {
    if (this.authService.globalLogoutUncertain()) return;
    this.accountPanel()?.close(false);
    this.spacesPanel()?.close(false);
    if (!this.navigationOpen()) return;
    this.navigationOpen.set(false);
    if (focus === 'menu') this.menuButton()?.nativeElement.focus({ preventScroll: true });
    else requestAnimationFrame(() => this.mainContent()?.nativeElement.focus({ preventScroll: true }));
  }

  private readonly router = inject(Router);

  logout(): void {
    this.authService.logout().subscribe({
      next: () => {
        void this.router.navigateByUrl('/login');
      },
      error: () => {
        /* The shell keeps private content hidden and offers retry. */
      },
    });
  }
}
