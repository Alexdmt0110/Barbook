import { ThemeSwitcher } from '../../shared/ui/theme-switcher/theme-switcher';
import {
  Component,
  ElementRef,
  HostListener,
  ViewChild,
  inject,
  output,
  signal,
} from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { GlobalLogout } from '../../core/auth/global-logout';

@Component({
  selector: 'app-account-panel',
  imports: [GlobalLogout, ThemeSwitcher],
  template: `
    <button
      #trigger
      type="button"
      class="account-trigger bb-button bb-button--ghost"
      aria-label="Compte et sécurité"
      aria-controls="account-panel"
      [attr.aria-expanded]="visible()"
      (click)="toggle()"
    >
      <span class="account-name">{{ auth.currentUser()?.displayName || 'Compte' }}</span>
      <span class="account-mobile-label">Compte</span>
      <span class="initial" aria-hidden="true">{{
        auth.currentUser()?.displayName?.charAt(0) || 'B'
      }}</span>
    </button>
    <section
      id="account-panel"
      class="account-panel"
      aria-label="Compte et sécurité"
      [hidden]="!visible()"
    >
      <div class="panel-heading">
        <h2>Compte et sécurité</h2>
        <button
          type="button"
          class="close-panel bb-button bb-button--ghost"
          aria-label="Fermer le panneau utilisateur"
          [disabled]="auth.globalLogoutUncertain()"
          (click)="close()"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
          >
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
      @if (auth.currentUser(); as user) {
        <div class="account-identity">
          <strong>{{ user.displayName }}</strong>
          <span>{{ user.email }}</span>
        </div>
      }
      <div class="account-settings">
        <app-theme-switcher class="in-account" />
        <button
          type="button"
          class="bb-button bb-button--ghost"
          [disabled]="auth.logoutPending() || auth.globalLogoutUncertain()"
          (click)="logoutRequested.emit()"
        >
          Déconnexion
        </button>
      </div>
      <app-global-logout />
    </section>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      min-width: 0;
    }
    .account-trigger {
      padding: 0.35rem 0.65rem;
    }
    .account-name {
      max-width: 11rem;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .account-mobile-label {
      display: none;
    }
    .account-settings {
      display: grid;
      gap: var(--space-2);
      margin-bottom: var(--space-4);
      justify-items: start;
    }
    .initial {
      display: grid;
      place-items: center;
      width: 1.75rem;
      height: 1.75rem;
      border-radius: 50%;
      background: var(--color-accent-soft-strong);
      color: var(--color-accent);
    }
    .account-panel {
      position: absolute;
      z-index: 30;
      right: 0;
      top: calc(100% + 1rem);
      width: min(38rem, calc(100vw - 2rem));
      max-height: calc(100dvh - 8rem);
      overflow: auto;
      overscroll-behavior: contain;
      padding: var(--space-4);
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-card);
      background: var(--color-surface-solid);
      color: var(--color-text);
      box-shadow: var(--shadow-card);
    }
    .account-panel[hidden] {
      display: none;
    }
    .panel-heading {
      position: sticky;
      top: calc(-1 * var(--space-4));
      z-index: 1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: var(--color-surface-solid);
      padding-block: var(--space-1);
      flex-wrap: wrap;
      gap: var(--space-3);
    }
    .close-panel {
      width: 44px;
      padding: 0;
    }
    .close-panel svg {
      width: 20px;
      height: 20px;
    }
    h2 {
      margin: 0;
      font-size: 1.2rem;
    }
    .account-identity {
      display: grid;
      gap: var(--space-1);
      margin: var(--space-3) 0 var(--space-4);
      padding-block: var(--space-3);
      border-bottom: 1px solid var(--color-border);
      overflow-wrap: anywhere;
    }
    .account-identity span {
      font-size: 0.875rem;
      color: var(--color-text-muted);
    }
    @media (max-width: 900px) {
      .account-trigger {
        width: 100%;
        justify-content: space-between;
      }
      .account-name {
        display: none;
      }
      .account-mobile-label {
        display: inline;
      }
      .account-panel {
        position: static;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        max-height: none;
        margin-block-start: var(--space-2);
        box-shadow: none;
      }
    }
  `,
})
export class AccountPanel {
  readonly auth = inject(AuthService);
  readonly opened = signal(false);
  readonly didOpen = output<void>();
  readonly logoutRequested = output<void>();
  @ViewChild(GlobalLogout) security?: GlobalLogout;
  @ViewChild('trigger') trigger?: ElementRef<HTMLButtonElement>;
  visible(): boolean {
    return this.opened() || this.auth.globalLogoutUncertain();
  }
  toggle(): void {
    if (this.visible()) this.close();
    else {
      this.opened.set(true);
      this.didOpen.emit();
    }
  }
  close(restoreFocus = true): void {
    if (this.auth.globalLogoutUncertain()) return;
    this.security?.cancel();
    this.opened.set(false);
    if (restoreFocus) this.trigger?.nativeElement.focus();
  }
  @HostListener('document:keydown.escape', ['$event']) escape(event: Event): void {
    if (event.defaultPrevented || !this.visible()) return;
    event.preventDefault();
    this.close();
  }
}
