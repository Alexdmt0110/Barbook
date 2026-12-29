import { RecipePhoto } from '../cocktails/recipe-photo/recipe-photo';
import { Component, computed, effect, inject, Injectable, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, of, switchMap, tap } from 'rxjs';
import { WorkspaceContext } from '../../core/workspaces/workspace-context';
import { CocktailDetail } from '../cocktails/data-access/cocktail.models';
import { CocktailsService } from '../cocktails/data-access/cocktails.service';
import {
  formatRecipeMeasurement,
  recipeMethodLabel,
} from '../cocktails/data-access/recipe-presentation';

@Injectable({ providedIn: 'root' })
class FeaturedRecipe {
  private readonly cocktails = inject(CocktailsService);
  private previous: { spaceId: string; page: number } | null = null;

  pick(spaceId: string): Observable<CocktailDetail | null> {
    return this.cocktails.getPersonalCocktails({ page: 1, pageSize: 1 }).pipe(
      switchMap((first) => {
        if (first.total === 0) return of(null);
        const previousPage =
          this.previous?.spaceId === spaceId && first.total > 1 && this.previous.page <= first.total
            ? this.previous.page
            : null;
        const count = first.total - (previousPage === null ? 0 : 1);
        let page = 1 + Math.floor(Math.random() * count);
        if (previousPage !== null && page >= previousPage) page++;
        const selected =
          page === 1 ? of(first) : this.cocktails.getPersonalCocktails({ page, pageSize: 1 });
        return selected.pipe(
          switchMap((result) => {
            // A recipe can be removed between the count and the selected page.
            const recipe = result.items[0] ?? first.items[0];
            if (!recipe) return of(null);
            return this.cocktails.getPersonalCocktail(recipe.slug).pipe(
              tap(() => {
                this.previous = { spaceId, page: result.items[0] ? page : 1 };
              }),
            );
          }),
        );
      }),
    );
  }
}

type FeatureState =
  { kind: 'loading' | 'empty' | 'error' } | { kind: 'ready'; recipe: CocktailDetail };

@Component({
  selector: 'app-home',
  imports: [RouterLink, RecipePhoto],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  private readonly workspace = inject(WorkspaceContext);
  private readonly featured = inject(FeaturedRecipe);
  readonly shared = computed(() => this.workspace.current()?.kind === 'SHARED');
  readonly title = computed(() =>
    this.shared() ? (this.workspace.current()?.name ?? 'Mon bar') : 'Mon carnet',
  );
  readonly intro = [
    'Et si on préparait celui-là ?',
    'Voyons ce qu’on a de bon.',
    'Une idée pour le prochain verre.',
  ][Math.floor(Math.random() * 3)];
  readonly state = signal<FeatureState>({ kind: 'loading' });
  readonly methodLabel = recipeMethodLabel;
  readonly measurement = formatRecipeMeasurement;

  constructor() {
    effect((onCleanup) => {
      const current = this.workspace.current();
      this.state.set({ kind: 'loading' });
      if (!current) return;
      const request = this.featured.pick(current.id).subscribe({
        next: (recipe) => this.state.set(recipe ? { kind: 'ready', recipe } : { kind: 'empty' }),
        error: () => this.state.set({ kind: 'error' }),
      });
      onCleanup(() => request.unsubscribe());
    });
  }
}
