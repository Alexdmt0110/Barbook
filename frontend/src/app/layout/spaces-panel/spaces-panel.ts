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
      <span>Espaces · {{
        workspace.current()?.kind === 'SHARED' ? workspace.current()?.name : 'Personnel'
      }}</span>
      <svg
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
        <button #mobileBack type="button" class="bb-button bb-button--ghost" (click)="dismiss()"><span class="desktop-close">Fermer</span><span class="mobile-back">← Retour</span></button>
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
    .space-trigger span {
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
    .mobile-back { display: none; }
    @media (max-width: 900px) {
      .mobile-back { display: inline; }
      .desktop-close, :host(.subview-open) .space-trigger { display: none; }
      .space-trigger {
        width: 100%;
        justify-content: space-between;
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
