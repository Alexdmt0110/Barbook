import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { WorkspaceContext } from '../../core/workspaces/workspace-context';
import { CocktailsService } from '../cocktails/data-access/cocktails.service';
import { CocktailDetail, CocktailListResult } from '../cocktails/data-access/cocktail.models';
import { Home } from './home';

describe('Accueil du carnet', () => {
  const personal = { id: 'personal', kind: 'PERSONAL', name: 'Personnel' } as const;
  const shared = { id: 'shared', kind: 'SHARED', name: 'Le Club' } as const;
  const current = signal<typeof personal | typeof shared>(personal);

  function page(slug?: string, total = slug ? 1 : 0) {
    return { items: slug ? [{ slug }] : [], total } as CocktailListResult;
  }

  beforeEach(() => {
    current.set(personal);
    TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideRouter([]), { provide: WorkspaceContext, useValue: { current } }],
    });
  });

  it('shows the empty state when the notebook has no recipes', () => {
    TestBed.overrideProvider(CocktailsService, {
      useValue: { getPersonalCocktails: () => of(page()) },
    });
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucune recette dans cet espace.');
  });

  it('discards a late response from the previous workspace', () => {
    const oldRecipe = new Subject<CocktailDetail>();
    const getPersonalCocktail = vi.fn(() => oldRecipe);
    TestBed.overrideProvider(CocktailsService, {
      useValue: {
        getPersonalCocktails: () => of(current() === personal ? page('private-recipe') : page()),
        getPersonalCocktail,
      },
    });
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    expect(getPersonalCocktail).toHaveBeenCalledWith('private-recipe');
    current.set(shared);
    fixture.detectChanges();
    oldRecipe.next({ name: 'Recette privée' } as CocktailDetail);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Le Club');
    expect(fixture.nativeElement.textContent).not.toContain('Recette privée');
    expect(fixture.componentInstance.state()).toEqual({ kind: 'empty' });
  });
});
