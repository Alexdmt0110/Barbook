import { BarAccentDirective } from '../../core/workspaces/bar-accent';
import { WorkspaceContext } from '../../core/workspaces/workspace-context';
import { SessionResume } from '../../core/auth/session-resume';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AccountPanel } from '../account-panel/account-panel';
import { AuthService } from '../../core/auth/auth.service';
import { ThemeSwitcher } from '../../shared/ui/theme-switcher/theme-switcher';

@Component({
  selector: 'app-shell',
  imports: [
    BarAccentDirective,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    ThemeSwitcher,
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
  private readonly mainContent = viewChild<ElementRef<HTMLElement>>('mainContent');

  closeNavigation(focus: 'menu' | 'main'): void {
    if (!this.navigationOpen()) return;
    this.navigationOpen.set(false);
    (focus === 'menu' ? this.menuButton() : this.mainContent())?.nativeElement.focus({
      preventScroll: true,
    });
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
