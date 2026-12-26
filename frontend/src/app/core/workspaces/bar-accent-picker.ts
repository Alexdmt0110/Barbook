import { Component, input, model } from '@angular/core';
import { accentTokens, BarAccent, barAccents, barAccentNames } from './bar-accent';

@Component({
  selector: 'app-bar-accent-picker',
  template: `
    <fieldset [disabled]="disabled()">
      <legend>Couleur de l’espace</legend>
      <div class="palette">
        @for (key of accents; track key) {
          <label>
            <input type="radio" name="barAccent" [value]="key"
              [checked]="selected() === key" (change)="selected.set(key)" />
            <span class="option">
              <span class="swatch" aria-hidden="true" [style.background-color]="color(key)"></span>
              <span>{{ names[key] }}</span>
              <span class="check" aria-hidden="true">✓</span>
            </span>
          </label>
        }
      </div>
    </fieldset>
  `,
  styles: `
    fieldset { min-inline-size: 0; margin: 0; padding: 0; border: 0; }
    legend { margin-bottom: var(--space-2); padding: 0; font-weight: 600; }
    .palette { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-2); }
    label { position: relative; min-inline-size: 0; }
    input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
    .option {
      display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center;
      gap: 0.3rem; min-height: 44px; height: 100%; padding: 0.4rem 0.45rem;
      border: 1px solid var(--color-border-strong); border-radius: var(--radius-control);
      font-size: 0.8125rem; overflow-wrap: anywhere;
    }
    .swatch { width: 0.75rem; height: 0.75rem; border: 1px solid var(--color-border-strong); border-radius: 50%; }
    .check { visibility: hidden; color: var(--color-text); }
    input:checked + .option { border-color: var(--color-text); background: var(--color-surface-hover); }
    input:checked + .option .check { visibility: visible; }
    input:focus-visible + .option { outline: 2px solid var(--color-focus-ring); outline-offset: 2px; }
    input:disabled { cursor: not-allowed; }
    input:disabled + .option { opacity: 0.65; }
  `,
})
export class BarAccentPicker {
  readonly selected = model.required<BarAccent>();
  readonly disabled = input(false);
  readonly accents = barAccents;
  readonly names = barAccentNames;
  color(key: BarAccent): string {
    return accentTokens(key, 'dark')!.color;
  }
}
