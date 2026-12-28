import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { ThemeSwitcher } from '../../shared/ui/theme-switcher/theme-switcher';
import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  ViewChild,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { GlobalLogout } from '../../core/auth/global-logout';

@Component({
  selector: 'app-account-panel',
  host: { '[class.subview-open]': 'visible()' },
  imports: [GlobalLogout, ThemeSwitcher, ReactiveFormsModule],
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
      <span class="account-mobile-label"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM5 21v-2a7 7 0 0 1 14 0v2" /></svg>Compte</span>
      <span class="account-mobile-arrow"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6" /></svg></span>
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
          #mobileBack
          class="close-panel mobile-back-control bb-button bb-button--ghost"
          aria-label="Fermer le panneau utilisateur"
          [disabled]="auth.globalLogoutUncertain()"
          (click)="close()"
        >
          <span class="mobile-back" aria-hidden="true"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6" /></svg></span>
          <svg
            class="desktop-icon"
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
        <button type="button" class="mobile-close bb-button bb-button--ghost"
          aria-label="Fermer la navigation" [disabled]="auth.globalLogoutUncertain()"
          (click)="drawerCloseRequested.emit()"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
      </div>
      @if (auth.currentUser(); as user) {
        <div class="account-identity">
          <strong>{{ user.displayName }}</strong>
          <span>{{ user.email }}</span>
          @if (!auth.globalLogoutUncertain()) {
            @if (editingName()) {
              <form class="profile-form" (submit)="saveName($event)">
                <label for="profile-display-name">Nom affiché</label>
                <input
                  id="profile-display-name"
                  [formControl]="name"
                  maxlength="80"
                  autocomplete="nickname"
                  [readonly]="profilePending()"
                />
                <div class="profile-actions">
                  <button
                    type="submit"
                    class="bb-button bb-button--primary"
                    [disabled]="name.invalid || profilePending()"
                  >
                    Enregistrer
                  </button>
                  <button
                    type="button"
                    class="bb-button bb-button--ghost"
                    [disabled]="profilePending()"
                    (click)="editingName.set(false)"
                  >
                    Annuler
                  </button>
                </div>
                @if (profileError()) {
                  <p role="alert">{{ profileError() }}</p>
                }
              </form>
            } @else {
              <button
                type="button"
                class="bb-button bb-button--ghost"
                (click)="editName(user.displayName)"
              >
                Modifier le nom
              </button>
            }
          }
        </div>
      }
      <div class="account-settings">
        <app-theme-switcher class="in-account" />
        <button
          type="button"
          class="bb-button bb-button--danger logout-button"
          [class.holding]="holdingLogout()"
          [disabled]="auth.logoutPending() || auth.globalLogoutUncertain()"
          aria-describedby="logout-instructions"
          (pointerdown)="beginLogoutHold($event)"
          (pointerup)="cancelLogoutHold()"
          (pointercancel)="cancelLogoutHold()"
          (lostpointercapture)="cancelLogoutHold()"
          (blur)="cancelLogoutHold()"
          (click)="confirmKeyboardLogout($event)"
        >
          <span>Déconnexion</span>
        </button>
        <p id="logout-instructions">Maintiens le bouton pour te déconnecter.</p>
      </div>
      <app-global-logout [hidden]="!auth.globalLogoutUncertain()" />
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
    .account-mobile-label, .account-mobile-arrow, .mobile-close {
      display: none;
    }
    .account-settings {
      display: grid;
      gap: var(--space-2);
      margin-bottom: var(--space-4);
      justify-items: start;
    }
    .profile-form,
    .profile-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .profile-form {
      flex-direction: column;
    }
    .profile-form input {
      min-height: 44px;
      padding: 0.5rem;
      color: inherit;
      background: var(--color-surface-solid);
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-control);
    }
    #logout-instructions {
      margin: 0;
      color: var(--color-text-muted);
      font-size: 0.85rem;
    }
    app-global-logout[hidden] {
      display: none;
    }
    .logout-button {
      position: relative;
      overflow: hidden;
      touch-action: manipulation;
      user-select: none;
    }
    .logout-button span {
      position: relative;
    }
    .logout-button::before {
      content: '';
      position: absolute;
      inset: 0;
      background: currentColor;
      opacity: 0.14;
      transform: scaleX(0);
      transform-origin: left center;
    }
    .logout-button.holding::before {
      animation: logout-progress 1s linear forwards;
    }
    @keyframes logout-progress {
      to {
        transform: scaleX(1);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .logout-button.holding::before {
        animation: none;
        transform: scaleX(1);
      }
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
    .mobile-back {
      display: none;
    }
    @media (max-width: 900px) {
      .mobile-back {
        display: inline;
      }
      .close-panel {
        width: auto;
        padding-inline: 0.65rem;
      }
      .close-panel .desktop-icon, .account-trigger .initial,
      :host(.subview-open) .account-trigger {
        display: none;
      }
      .account-trigger {
        width: 100%;
        min-height: 46px;
        justify-content: space-between;
        border-color: transparent;
        padding-inline: 0.6rem;
      }
      .account-name {
        display: none;
      }
      .account-mobile-label {
        display: inline-flex;
        align-items: center;
        gap: 0.65rem;
      }
      .account-mobile-label svg, .account-mobile-arrow svg {
        width: 20px; height: 20px; color: var(--color-text-muted);
      }
      .account-mobile-arrow { display: grid; }
      .panel-heading {
        display: grid;
        grid-template-columns: 44px minmax(0, 1fr) 44px;
        min-height: 56px;
        margin-bottom: 0.6rem;
        padding: 0 0 0.625rem;
        border-bottom: 1px solid var(--color-border);
        gap: 0.25rem;
      }
      .panel-heading h2 {
        grid-column: 2;
        grid-row: 1;
        font: 700 1.4rem/1.15 Georgia, serif;
      }
      .panel-heading .mobile-back-control {
        grid-column: 1;
        grid-row: 1;
        padding: 0;
        width: 44px;
        border-color: transparent;
      }
      .mobile-close {
        display: grid;
        grid-column: 3;
        grid-row: 1;
        place-items: center;
        width: 44px;
        min-height: 44px;
        padding: 0;
        border-color: transparent;
      }
      .mobile-icon, .mobile-close svg {
        display: block;
        width: 20px;
        height: 20px;
      }
      .panel-heading { position: static; }
      .panel-heading .mobile-back svg { display: block; }
      .account-panel {
        position: static;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        max-height: none;
        margin-block-start: 0;
        padding: 0;
        border: 0;
        border-radius: 0;
        box-shadow: none;
      }
    }
  `,
})
export class AccountPanel {
  readonly auth = inject(AuthService);
  readonly opened = signal(false);
  readonly mobileBack = viewChild<ElementRef<HTMLButtonElement>>('mobileBack');
  readonly didOpen = output<void>();
  readonly logoutRequested = output<void>();
  readonly drawerCloseRequested = output<void>();
  @ViewChild(GlobalLogout) security?: GlobalLogout;
  @ViewChild('trigger') trigger?: ElementRef<HTMLButtonElement>;
  private readonly destroy = inject(DestroyRef);
  readonly name = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.minLength(2), Validators.maxLength(80)],
  });
  readonly editingName = signal(false);
  readonly profilePending = signal(false);
  readonly profileError = signal<string | null>(null);
  readonly holdingLogout = signal(false);
  private logoutTimer?: ReturnType<typeof setTimeout>;
  constructor() {
    this.destroy.onDestroy(() => this.cancelLogoutHold());
  }

  editName(currentName: string): void {
    this.profileError.set(null);
    this.name.reset(currentName);
    this.editingName.set(true);
  }

  saveName(event: Event): void {
    event.preventDefault();
    const value = this.name.value.trim();
    if (this.profilePending() || value.length < 2 || value.length > 80) return;
    this.profilePending.set(true);
    this.profileError.set(null);
    this.auth
      .updateDisplayName(value)
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.profilePending.set(false)),
      )
      .subscribe({
        next: () => this.editingName.set(false),
        error: () => this.profileError.set('Le nom n’a pas pu être confirmé. Tu peux réessayer.'),
      });
  }

  beginLogoutHold(event: PointerEvent): void {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      !this.visible() ||
      this.auth.logoutPending() ||
      this.auth.globalLogoutUncertain()
    )
      return;
    this.cancelLogoutHold();
    (event.currentTarget as HTMLButtonElement).setPointerCapture(event.pointerId);
    this.holdingLogout.set(true);
    this.logoutTimer = setTimeout(() => {
      this.cancelLogoutHold();
      if (this.visible() && !this.auth.logoutPending() && !this.auth.globalLogoutUncertain())
        this.logoutRequested.emit();
    }, 1000);
  }

  cancelLogoutHold(): void {
    clearTimeout(this.logoutTimer);
    this.logoutTimer = undefined;
    this.holdingLogout.set(false);
  }

  confirmKeyboardLogout(event: MouseEvent): void {
    if (
      event.detail === 0 &&
      !this.auth.logoutPending() &&
      !this.auth.globalLogoutUncertain() &&
      window.confirm('Te déconnecter de cet appareil ?')
    )
      this.logoutRequested.emit();
  }

  visible(): boolean {
    return this.opened() || this.auth.globalLogoutUncertain();
  }
  toggle(): void {
    if (this.visible()) this.close();
    else {
      this.opened.set(true);
      this.didOpen.emit();
      if (
        this.trigger?.nativeElement.ownerDocument.defaultView?.matchMedia?.('(max-width: 900px)')
          .matches
      ) {
        requestAnimationFrame(() => this.mobileBack()?.nativeElement.focus());
      }
    }
  }
  close(restoreFocus = true): void {
    if (this.auth.globalLogoutUncertain()) return;
    this.cancelLogoutHold();
    if (!this.profilePending()) this.editingName.set(false);
    this.security?.cancel();
    this.opened.set(false);
    if (restoreFocus) {
      const trigger = this.trigger?.nativeElement;
      if (trigger?.ownerDocument.defaultView?.matchMedia?.('(max-width: 900px)').matches) {
        requestAnimationFrame(() => trigger.focus());
      } else trigger?.focus();
    }
  }
  @HostListener('document:keydown.escape', ['$event']) escape(event: Event): void {
    if (event.defaultPrevented || !this.visible()) return;
    event.preventDefault();
    this.close();
  }
}
