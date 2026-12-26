import { HttpClient } from '@angular/common/http';
import { Component, effect, inject, input, signal } from '@angular/core';
import { WorkspaceContext } from '../../../core/workspaces/workspace-context';

@Component({
  selector: 'app-recipe-photo',
  template: `
    @if (displayed() || fallback(); as image) {
      <img [src]="image" [alt]="description()" loading="lazy" (error)="showFallback()" />
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    img {
      display: block;
      width: 100%;
      height: 100%;
      max-height: inherit;
      object-fit: cover;
    }
  `,
})
export class RecipePhoto {
  private readonly workspace = inject(WorkspaceContext);
  private readonly http = inject(HttpClient);
  readonly url = input<string | null>(null);
  readonly fallback = input<string | null>(null);
  readonly description = input('');
  readonly displayed = signal<string | null>(null);

  constructor() {
    effect((cleanup) => {
      const current = this.workspace.current();
      const url = this.url();
      this.displayed.set(null);
      if (!url) return;
      const match = /^\/api\/(cocktails\/id\/[a-f0-9-]{36}\/photo)$/i.exec(url);
      if (!match) {
        this.displayed.set(url);
        return;
      }
      if (!current) return;
      let objectUrl: string | undefined;
      const request = this.workspace
        .request(match[1], false, (path) => this.http.get(path, { responseType: 'blob' }))
        .subscribe({
          next: (blob) => {
            objectUrl = URL.createObjectURL(blob);
            this.displayed.set(objectUrl);
          },
          error: () => this.displayed.set(null),
        });
      cleanup(() => {
        request.unsubscribe();
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      });
    });
  }

  showFallback(): void {
    if (this.displayed() !== this.fallback()) this.displayed.set(null);
  }
}
