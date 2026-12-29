import { Component, ElementRef, HostListener, inject, output, signal, viewChild } from '@angular/core';
import { WorkspaceContext } from '../../core/workspaces/workspace-context';
import { WorkspaceSwitcher } from '../../core/workspaces/workspace-switcher';

@Component({
  selector: 'app-spaces-panel',
  host: { '[class.subview-open]': 'opened()' },
  imports: [WorkspaceSwitcher],
  template: `
    <button
      #trigger
      type="button"
      class="space-trigger bb-button bb-button--ghost"
      aria-label="Espaces"
      aria-controls="spaces-panel"
      [attr.aria-expanded]="opened()"
      (click)="toggle()"
    >
      <span class="space-trigger-desktop">Espaces · {{
        workspace.current()?.kind === 'SHARED' ? workspace.current()?.name : 'Personnel'
      }}</span>
      <span class="space-trigger-mobile">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m3 7 9-4 9 4-9 4zm0 5 9 4 9-4m-18 5 9 4 9-4" /></svg>
        <span>Espaces<small>{{ workspace.current()?.kind === 'SHARED' ? workspace.current()?.name : 'Personnel' }}</small></span>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6" /></svg>
      </span>
      <svg
        class="space-chevron-desktop"
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="m6 9 6 6 6-6" />
      </svg>
    </button>
    <section
      id="spaces-panel"
      aria-label="Espaces"
      class="spaces-panel"
      tabindex="-1"
      [hidden]="!opened()"

    >
      <div class="spaces-heading">
        <h2>Espaces</h2>
        <button #mobileBack type="button" class="mobile-back-control bb-button bb-button--ghost" (click)="dismiss()"><span class="desktop-close">Fermer</span><span class="mobile-back"><span class="mobile-back-label">← Retour</span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6" /></svg></span></button>
        <button type="button" class="mobile-close bb-button bb-button--ghost"
          aria-label="Fermer la navigation" (click)="drawerCloseRequested.emit()"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m6 6 12 12M18 6 6 18" /></svg></button>
      </div>
      <app-workspace-switcher [opened]="opened()" (changed)="onSelected()" />
    </section>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      min-width: 0;
    }
    .space-trigger-desktop {
      max-width: 11rem;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .space-trigger svg {
      width: 18px;
      height: 18px;
    }
    .spaces-panel {
      position: absolute;
      z-index: 31;
      top: calc(100% + 0.7rem);
      right: 0;
      width: min(34rem, calc(100vw - 2 * var(--page-gutter)));
      max-height: calc(100dvh - 5rem);
      overflow: auto;
      overscroll-behavior: contain;
      padding: var(--space-4);
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-card);
      background: var(--color-surface-solid);
      box-shadow: var(--shadow-card);
    }
    .spaces-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }
    h2 {
      margin: 0;
      font-size: 1.15rem;
    }
    .mobile-back, .mobile-close, .space-trigger-mobile { display: none; }
    @media (max-width: 900px) {
      .mobile-back { display: grid; place-items: center; }
      .mobile-back-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
      .desktop-close, .space-trigger-desktop, .space-chevron-desktop, :host(.subview-open) .space-trigger { display: none; }
      .space-trigger {
        width: 100%;
        min-height: 46px;
        padding-inline: 0.6rem;
        border-color: transparent;
      }
      .space-trigger-mobile {
        display: grid;
        grid-template-columns: 20px minmax(0, 1fr) 20px;
        align-items: center;
        gap: 0.65rem;
        width: 100%;
        text-align: start;
      }
      .space-trigger-mobile svg { width: 20px; height: 20px; color: var(--color-text-muted); }
      .space-trigger-mobile small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-text-muted); font-size: 0.73rem; font-weight: 400; }
      .spaces-heading {
        display: grid;
        grid-template-columns: 44px minmax(0, 1fr) 44px;
        min-height: 56px;
        margin-bottom: 0.6rem;
        padding: 0 0 0.625rem;
        border-bottom: 1px solid var(--color-border);
        gap: 0.25rem;
      }
      .spaces-heading h2 {
        grid-column: 2;
        grid-row: 1;
        font: 700 1.4rem/1.15 Georgia, serif;
      }
      .spaces-heading .mobile-back-control {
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
      .spaces-panel {
        position: static;
        width: auto;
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
export class SpacesPanel {
  readonly workspace = inject(WorkspaceContext);
  readonly opened = signal(false);
  readonly mobileBack = viewChild<ElementRef<HTMLButtonElement>>('mobileBack');
  readonly didOpen = output<void>();
  readonly selected = output<void>();
  readonly dismissed = output<void>();
  readonly drawerCloseRequested = output<void>();
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');

  toggle(): void {
    if (this.opened()) this.close();
    else {
      this.opened.set(true);
      this.didOpen.emit();
      if (this.trigger()?.nativeElement.ownerDocument.defaultView?.matchMedia?.('(max-width: 900px)').matches) {
        requestAnimationFrame(() => this.mobileBack()?.nativeElement.focus());
      }
    }
  }

  close(restoreFocus = true): void {
    if (!this.opened()) return;
    this.opened.set(false);
    if (restoreFocus) {
      const trigger = this.trigger()?.nativeElement;
      if (trigger?.ownerDocument.defaultView?.matchMedia?.('(max-width: 900px)').matches) {
        requestAnimationFrame(() => trigger.focus());
      } else trigger?.focus();
    }
  }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    if (!this.opened() || event.defaultPrevented) return;
    event.preventDefault();
    this.dismiss();
  }

  dismiss(): void {
    this.close();
    this.dismissed.emit();
  }

  onSelected(): void {
    this.close();
    this.selected.emit();
  }
}
