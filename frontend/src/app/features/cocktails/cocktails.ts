import { RecipePhoto } from './recipe-photo/recipe-photo';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  forkJoin,
  map,
  of,
  Subject,
  switchMap,
} from 'rxjs';
import {
  CocktailListQuery,
  CocktailListResult,
  CocktailSummary,
  CocktailSummaryFolder,
  CocktailSummaryTag,
  CocktailType,
  RecipeMethod,
} from './data-access/cocktail.models';
import { CocktailsService } from './data-access/cocktails.service';

const DEFAULT_PAGE_SIZE = 24;
const SEARCH_DEBOUNCE_MS = 300;

interface CocktailLoadState {
  result: CocktailListResult | null;
  error: unknown | null;
}

@Component({
  selector: 'app-cocktails',
  imports: [RouterLink, RecipePhoto],
  templateUrl: './cocktails.html',
  styleUrl: './cocktails.css',
})
export class Cocktails implements OnInit {
  private readonly cocktailsService = inject(CocktailsService);

  private readonly destroyRef = inject(DestroyRef);

  private readonly searchChanges = new Subject<string>();

  private readonly loadRequests = new Subject<CocktailListQuery>();

  readonly cocktails = signal<CocktailSummary[]>([]);

  readonly availableFolders = signal<CocktailSummaryFolder[]>([]);

  readonly availableTags = signal<CocktailSummaryTag[]>([]);

  readonly isLoading = signal(true);

  readonly isLoadingOrganizationFilters = signal(true);

  readonly errorMessage = signal<string | null>(null);

  readonly organizationFiltersErrorMessage = signal<string | null>(null);

  readonly searchTerm = signal('');

  readonly selectedType = signal<CocktailType | ''>('');

  readonly selectedMethod = signal<RecipeMethod | ''>('');

  readonly selectedFolderId = signal('');

  readonly selectedTagId = signal('');

  readonly currentPage = signal(1);

  readonly pageSize = signal(DEFAULT_PAGE_SIZE);

  readonly total = signal(0);

  readonly totalPages = signal(0);

  readonly hasCocktailLibrary = signal(false);

  private readonly appliedSearchTerm = signal('');

  readonly loadingPlaceholders = [0, 1, 2];

  readonly typeOptions: readonly {
    value: CocktailType;
    label: string;
  }[] = [
    {
      value: 'CLASSIC',
      label: 'Classique',
    },
    {
      value: 'PERSONAL_CREATION',
      label: 'Création',
    },
    {
      value: 'VARIATION',
      label: 'Variation',
    },
  ];

  readonly methodOptions: readonly {
    value: RecipeMethod;
    label: string;
  }[] = [
    {
      value: 'SHAKER',
      label: 'Shaker',
    },
    {
      value: 'MIXING_GLASS',
      label: 'Verre à mélange',
    },
    {
      value: 'BUILD',
      label: 'Direct au verre',
    },
    {
      value: 'BLENDER',
      label: 'Blender',
    },
  ];

  readonly mobileDraft = signal<Record<string, string>>({});
  readonly mobileFilters = computed(() => [
    { key: 'type', title: 'Type', options: this.typeOptions, active: this.selectedType(), unavailable: false },
    { key: 'method', title: 'Méthode', options: this.methodOptions, active: this.selectedMethod(), unavailable: false },
    {
      key: 'folder', title: 'Dossier', active: this.selectedFolderId(),
      options: this.availableFolders().map(({ id, name }) => ({ value: id, label: name })),
      unavailable: this.isLoadingOrganizationFilters() || !!this.organizationFiltersErrorMessage(),
    },
    {
      key: 'tag', title: 'Tag', active: this.selectedTagId(),
      options: this.availableTags().map(({ id, name }) => ({ value: id, label: name })),
      unavailable: this.isLoadingOrganizationFilters() || !!this.organizationFiltersErrorMessage(),
    },
  ]);
  readonly activeMobileFilters = computed(() =>
    this.mobileFilters().flatMap(({ key, title, active, options }) => {
      const match = options.find((option) => option.value === active);
      return match ? [{ key, title, label: match.label }] : [];
    }),
  );

  openFilters(panel: HTMLDialogElement): void {
    this.mobileDraft.set(Object.fromEntries(this.mobileFilters().map(({ key, active }) => [key, active])));
    panel.showModal();
  }

  updateFilterDraft(key: string, value: string): void {
    this.mobileDraft.update((draft) => ({ ...draft, [key]: value }));
  }

  applyMobileFilters(panel: HTMLDialogElement): void {
    this.applyFilterValues(this.mobileDraft());
    panel.close();
  }

  removeMobileFilter(key: string): void {
    const current = Object.fromEntries(this.mobileFilters().map(({ key, active }) => [key, active]));
    this.applyFilterValues({ ...current, [key]: '' });
  }

  private applyFilterValues(values: Record<string, string>): void {
    this.selectedType.set(this.typeOptions.find(({ value }) => value === values['type'])?.value ?? '');
    this.selectedMethod.set(this.methodOptions.find(({ value }) => value === values['method'])?.value ?? '');
    this.selectedFolderId.set(this.availableFolders().find(({ id }) => id === values['folder'])?.id ?? '');
    this.selectedTagId.set(this.availableTags().find(({ id }) => id === values['tag'])?.id ?? '');
    this.currentPage.set(1);
    this.loadCocktails();
  }

  readonly hasActiveFilters = computed(
    () =>
      this.appliedSearchTerm().length > 0 ||
      this.selectedType() !== '' ||
      this.selectedMethod() !== '' ||
      this.selectedFolderId() !== '' ||
      this.selectedTagId() !== '',
  );

  readonly showLibraryTools = computed(() => this.hasCocktailLibrary() || this.hasActiveFilters());

  readonly canGoPrevious = computed(() => this.currentPage() > 1);

  readonly canGoNext = computed(
    () => this.totalPages() > 0 && this.currentPage() < this.totalPages(),
  );

  ngOnInit(): void {
    this.observeLoadRequests();
    this.observeSearchChanges();

    this.loadOrganizationFilters();
    this.loadCocktails();
  }

  loadCocktails(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.loadRequests.next(this.buildListQuery());
  }

  loadOrganizationFilters(): void {
    this.isLoadingOrganizationFilters.set(true);

    this.organizationFiltersErrorMessage.set(null);

    forkJoin({
      folders: this.cocktailsService.getPersonalFolders(),
      tags: this.cocktailsService.getPersonalTags(),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ folders, tags }) => {
          this.availableFolders.set(folders);

          this.availableTags.set(tags);

          this.isLoadingOrganizationFilters.set(false);
        },
        error: (error: unknown) => {
          this.isLoadingOrganizationFilters.set(false);

          this.organizationFiltersErrorMessage.set(
            this.resolveOrganizationFiltersErrorMessage(error),
          );
        },
      });
  }

  onSearchInput(value: string): void {
    this.searchTerm.set(value);
    this.searchChanges.next(value);
  }

  onTypeChange(value: string): void {
    const type = this.typeOptions.find((option) => option.value === value)?.value ?? '';

    if (type === this.selectedType()) {
      return;
    }

    this.selectedType.set(type);
    this.currentPage.set(1);

    this.loadCocktails();
  }

  onMethodChange(value: string): void {
    const method = this.methodOptions.find((option) => option.value === value)?.value ?? '';

    if (method === this.selectedMethod()) {
      return;
    }

    this.selectedMethod.set(method);
    this.currentPage.set(1);

    this.loadCocktails();
  }

  onFolderChange(value: string): void {
    const folderId = this.availableFolders().some((folder) => folder.id === value) ? value : '';

    if (folderId === this.selectedFolderId()) {
      return;
    }

    this.selectedFolderId.set(folderId);
    this.currentPage.set(1);

    this.loadCocktails();
  }

  onTagChange(value: string): void {
    const tagId = this.availableTags().some((tag) => tag.id === value) ? value : '';

    if (tagId === this.selectedTagId()) {
      return;
    }

    this.selectedTagId.set(tagId);
    this.currentPage.set(1);

    this.loadCocktails();
  }

  clearFilters(): void {
    this.searchTerm.set('');
    this.appliedSearchTerm.set('');
    this.selectedType.set('');
    this.selectedMethod.set('');
    this.selectedFolderId.set('');
    this.selectedTagId.set('');
    this.currentPage.set(1);

    this.searchChanges.next('');

    this.loadCocktails();
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages() || page === this.currentPage()) {
      return;
    }

    this.currentPage.set(page);

    this.loadCocktails();
  }

  typeLabel(type: CocktailType): string {
    return this.typeOptions.find((option) => option.value === type)?.label ?? type;
  }

  methodLabel(method: RecipeMethod): string {
    return this.methodOptions.find((option) => option.value === method)?.label ?? method;
  }

  cocktailCountLabel(): string {
    const count = this.total();

    return `${count} cocktail${count > 1 ? 's' : ''}`;
  }

  private observeSearchChanges(): void {
    this.searchChanges
      .pipe(
        map((value) => value.trim()),
        debounceTime(SEARCH_DEBOUNCE_MS),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((normalizedSearch) => {
        if (normalizedSearch === this.appliedSearchTerm()) {
          return;
        }

        this.appliedSearchTerm.set(normalizedSearch);

        this.currentPage.set(1);

        this.loadCocktails();
      });
  }

  private observeLoadRequests(): void {
    this.loadRequests
      .pipe(
        switchMap((query) =>
          this.cocktailsService.getPersonalCocktails(query).pipe(
            map((result): CocktailLoadState => ({
              result,
              error: null,
            })),
            catchError((error: unknown) =>
              of<CocktailLoadState>({
                result: null,
                error,
              }),
            ),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((state) => {
        this.isLoading.set(false);

        if (state.error !== null) {
          this.errorMessage.set(this.resolveErrorMessage(state.error));

          return;
        }

        if (!state.result) {
          return;
        }

        this.applyListResult(state.result);
      });
  }

  private buildListQuery(): CocktailListQuery {
    return {
      search: this.appliedSearchTerm() || undefined,
      type: this.selectedType() || undefined,
      method: this.selectedMethod() || undefined,
      folderId: this.selectedFolderId() || undefined,
      tagId: this.selectedTagId() || undefined,
      page: this.currentPage(),
      pageSize: this.pageSize(),
    };
  }

  private applyListResult(result: CocktailListResult): void {
    this.cocktails.set(result.items);

    this.currentPage.set(result.page);

    this.pageSize.set(result.pageSize);

    this.total.set(result.total);

    this.totalPages.set(result.totalPages);

    if (result.total > 0) {
      this.hasCocktailLibrary.set(true);
    }
  }

  private resolveErrorMessage(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return 'Une erreur inattendue est survenue.';
    }

    if (error.status === 0) {
      return 'Impossible de joindre Barbook. Vérifie que le serveur est disponible.';
    }

    if (error.status === 401) {
      return 'Ta session n’est plus valide. Reconnecte-toi pour continuer.';
    }

    return 'Impossible de charger tes cocktails pour le moment.';
  }

  private resolveOrganizationFiltersErrorMessage(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) {
      return 'Impossible de charger les dossiers et les tags.';
    }

    if (error.status === 0) {
      return 'Impossible de joindre Barbook pour charger les dossiers et les tags.';
    }

    if (error.status === 401) {
      return 'Ta session n’est plus valide.';
    }

    return 'Impossible de charger les dossiers et les tags.';
  }
}
