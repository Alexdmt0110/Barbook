import {
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { RecipePhoto } from './recipe-photo';

@Component({
  selector: 'app-recipe-photo-editor',
  imports: [RecipePhoto],
  template: `
    <fieldset [disabled]="disabled() || busy()">
      <legend>Photo du cocktail</legend>
      @if (value(); as jpeg) {
        <img [src]="'data:image/jpeg;base64,' + jpeg" alt="Aperçu de la photo sélectionnée" />
      } @else if (value() === undefined && existing()) {
        <app-recipe-photo [url]="existing()" description="Photo actuelle" />
      }
      <div class="photo-buttons">
        <label class="photo-option">
          Choisir une image
          <input type="file" accept="image/*" (change)="choose($event)" />
        </label>
        <label class="photo-option">
          Prendre une photo
          <input type="file" accept="image/*" capture="environment" (change)="choose($event)" />
        </label>
        @if (value() || (value() === undefined && existing())) {
          <button type="button" class="bb-button bb-button--ghost" (click)="value.set(null)">
            Retirer la photo
          </button>
        }
        @if (value() === null && existing()) {
          <button type="button" class="bb-button bb-button--ghost" (click)="value.set(undefined)">
            Garder la photo actuelle
          </button>
        }
      </div>
    </fieldset>
    @if (busy()) {
      <p role="status">Préparation de la photo…</p>
    }
    @if (error()) {
      <p role="alert">{{ error() }}</p>
    }
  `,
  styles: `
    fieldset {
      display: grid;
      gap: 0.55rem;
      margin-block: 0.8rem;
    }
    img,
    app-recipe-photo {
      max-height: 10rem;
      width: min(100%, 16rem);
      object-fit: cover;
    }
    .photo-buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
    }
    .photo-option {
      position: relative;
      display: inline-flex;
      min-height: 44px;
      align-items: center;
      padding: 0.4rem 0.7rem;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-control);
      cursor: pointer;
    }
    .photo-option input {
      position: absolute;
      inset: 0;
      width: 100%;
      opacity: 0;
      cursor: pointer;
    }
    .photo-option:focus-within {
      outline: 2px solid var(--color-focus-ring);
    }
  `,
})
export class RecipePhotoEditor {
  readonly value = model<string | null | undefined>(undefined);
  readonly existing = input<string | null>(null);
  readonly disabled = input(false);
  readonly resetKey = input<unknown>();
  readonly processing = output<boolean>();
  readonly busy = signal(false);
  readonly error = signal('');
  private generation = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.generation++;
    });
    effect(() => {
      this.resetKey();
      this.generation++;
      this.error.set('');
      untracked(() => {
        if (this.busy()) {
          this.busy.set(false);
          this.processing.emit(false);
        }
      });
    });
  }

  async choose(event: Event): Promise<void> {
    const field = event.target as HTMLInputElement;
    const file = field.files?.item(0);
    field.value = '';
    if (!file || this.disabled() || this.busy()) return;
    if (file.size > 20 * 1024 * 1024) {
      this.error.set('Choisis une image de moins de 20 Mo.');
      return;
    }
    const generation = ++this.generation;
    this.error.set('');
    this.busy.set(true);
    this.processing.emit(true);
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = objectUrl;
      await image.decode();
      if (!image.naturalWidth || !image.naturalHeight) throw new Error('Empty image');
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      for (const [size, quality] of [
        [720, 0.77],
        [640, 0.7],
        [512, 0.62],
        [420, 0.56],
      ]) {
        const scale = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight));
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const jpeg = canvas.toDataURL('image/jpeg', quality).split(',')[1];
        if (jpeg && jpeg.length <= 61440) {
          if (generation === this.generation) this.value.set(jpeg);
          return;
        }
      }
      throw new Error('Image did not fit');
    } catch {
      if (generation === this.generation)
        this.error.set('Impossible de préparer cette photo. Essaie une autre image.');
    } finally {
      URL.revokeObjectURL(objectUrl);
      if (generation === this.generation) {
        this.busy.set(false);
        this.processing.emit(false);
      }
    }
  }
}
