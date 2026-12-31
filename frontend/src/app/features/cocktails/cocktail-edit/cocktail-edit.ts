import { RecipePhotoEditor } from '../recipe-photo/recipe-photo-editor';
import { RecipeNameAvailability } from '../recipe-name-availability/recipe-name-availability';
import { WorkspaceContext } from '../../../core/workspaces/workspace-context';
import { HttpErrorResponse } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  Injector,
  DestroyRef,
  HostListener,
  OnInit,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, finalize, takeUntil } from 'rxjs';
import { DraftLease, DraftStore } from '../../../core/drafts/draft-store.service';
import { FormDraft } from '../../../core/drafts/form-draft';
import { DraftNotice } from '../../../core/drafts/draft-notice';
import { IngredientAutocomplete } from '../../ingredients/ui/ingredient-autocomplete';
import { IngredientSuggestion } from '../../ingredients/data-access/ingredient.models';
import { toSlug } from '../../../shared/utils/slug';
import { CocktailContentSnapshot } from '../data-access/cocktail-content.models';
import { CocktailsService } from '../data-access/cocktails.service';
import {
  COCKTAIL_TYPE_OPTIONS,
  GARNISH_UNIT_OPTIONS,
  INGREDIENT_UNIT_OPTIONS,
  RECIPE_METHOD_OPTIONS,
} from '../cocktail-create/cocktail-create.options';
import {
  alcoholicEditIngredients,
  createEditForm,
  editContent,
  editGarnish,
  editIngredient,
  editStep,
  fillEditDraft,
  fillEditForm,
} from './cocktail-edit.form';
import { isEditDraft } from './cocktail-edit.draft';
import { CocktailContentPreview } from './cocktail-content-preview';
import { CocktailDetail, CocktailOrganizationResult } from '../data-access/cocktail.models';
import { CocktailOrganizationEditor } from '../cocktail-detail/cocktail-organization-editor/cocktail-organization-editor';

@Component({
  selector: 'app-cocktail-edit',
  imports: [
    RecipePhotoEditor,
    ReactiveFormsModule,
    RouterLink,
    IngredientAutocomplete,
    DraftNotice,
    CocktailContentPreview,
    CocktailOrganizationEditor,
    RecipeNameAvailability,
  ],
  templateUrl: './cocktail-edit.html',
  styleUrls: ['../cocktail-create/cocktail-create.css', './cocktail-edit.css'],
})
export class CocktailEdit implements OnInit {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private initialForm = '';
  private readonly edited = signal(false);
  readonly hasChanges = computed(() => this.edited() || this.photoJpeg() !== undefined);
  private readonly nameAvailability = viewChild(RecipeNameAvailability);
  readonly workspace = inject(WorkspaceContext);
  private accessVersion: number | undefined;
  private readonly organizationEditor = viewChild(CocktailOrganizationEditor);
  readonly organization = signal<CocktailDetail | null>(null);
  readonly organizationLoading = signal(false);
  readonly organizationError = signal<string | null>(null);
  private readonly fb = inject(FormBuilder);
  private readonly store = inject(DraftStore);
  private readonly api = inject(CocktailsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly routeReset = new Subject<void>();
  private lease: DraftLease | null = null;
  private version = 0;
  private applying = false;
  private readonly catalog = new Map<string, number | null>();
  readonly form = createEditForm(this.fb);
  readonly loaded = signal<CocktailContentSnapshot | null>(null);
  readonly comparison = signal<CocktailContentSnapshot | null>(null);
  readonly draft = signal<FormDraft | null>(null);
  readonly loading = signal(true);
  readonly submitting = signal(false);
  readonly photoJpeg = signal<string | null | undefined>(undefined);
  readonly photoProcessing = signal(false);
  readonly comparing = signal(false);
  readonly error = signal<string | null>(null);
  readonly success = signal<string | null>(null);
  readonly types = COCKTAIL_TYPE_OPTIONS;
  readonly methods = RECIPE_METHOD_OPTIONS;
  readonly units = INGREDIENT_UNIT_OPTIONS;
  readonly garnishUnits = GARNISH_UNIT_OPTIONS;
  readonly abvModes = [
    { value: 'INHERIT', label: 'Hériter du catalogue' },
    { value: 'OVERRIDE', label: 'Remplacer pour cette recette' },
    { value: 'UNKNOWN', label: 'Degré explicitement inconnu' },
  ];

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (!this.applying) {
        this.updateEdited();
        this.draft()?.capture(this.draftValue());
        this.success.set(null);
      }
    });
  }
  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.routeReset.next();
      this.loaded.set(null);
      this.organization.set(null);
      this.organizationError.set(null);
      this.organizationLoading.set(false);
      this.catalog.clear();
      this.comparison.set(null);
      this.draft.set(null);
      this.lease = this.store.lease();
      this.loadInitial(params.get('id') ?? '');
    });
  }
  private current(): boolean {
    return this.store.valid(this.lease);
  }
  private draftValue() {
    return {
      schema: 1 as const,
      ...(this.accessVersion !== undefined ? { accessVersion: this.accessVersion } : {}),
      form: this.form.getRawValue(),
    };
  }
  private updateEdited(): void {
    this.edited.set(JSON.stringify(this.form.getRawValue()) !== this.initialForm);
  }
  private apply(snapshot: CocktailContentSnapshot): void {
    this.applying = true;
    snapshot.content.ingredients.forEach((i) =>
      this.catalog.set(toSlug(i.ingredientName), i.ingredientDefaultAbv),
    );
    fillEditForm(this.form, this.fb, snapshot.content);
    this.initialForm = JSON.stringify(this.form.getRawValue());
    this.edited.set(false);
    this.version = snapshot.contentVersion;
    this.accessVersion = snapshot.accessVersion;
    this.loaded.set(snapshot);
    this.photoJpeg.set(undefined);
    this.applying = false;
  }
  private loadInitial(id: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.api
      .getPersonalCocktailContent(id)
      .pipe(
        takeUntil(this.routeReset),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (snapshot) => {
          if (!this.current() || snapshot.id.toLowerCase() !== id.toLowerCase()) return;
          this.apply(snapshot);
          this.draft.set(
            new FormDraft(this.store, `edit:${snapshot.id}`, snapshot.contentVersion, (value) =>
              isEditDraft(value),
            ),
          );
        },
        error: (error) => {
          if (this.current()) this.error.set(this.message(error));
        },
      });
  }
  retryLoad(): void {
    if (!this.loaded()) this.loadInitial(this.route.snapshot.paramMap.get('id') ?? '');
  }
  restoreDraft(): void {
    const draft = this.draft();
    const version = draft?.candidate()?.version;
    if (!this.current() || !draft || version === undefined) return;
    const value = draft.restore();
    if (!isEditDraft(value)) return;
    this.applying = true;
    fillEditDraft(this.form, this.fb, value.form);
    this.updateEdited();
    this.version = version;
    this.accessVersion = value.accessVersion;
    if (
      this.workspace.current()?.kind === 'SHARED' &&
      this.accessVersion !== this.loaded()?.accessVersion
    )
      draft.conflict.set(true);
    this.applying = false;
  }
  discardDraft(): void {
    const loaded = this.loaded();
    const draft = this.draft();
    if (!this.current() || !loaded || !draft || this.submitting()) return;
    if (!window.confirm('Abandonner ce brouillon et sa saisie ?')) return;
    // A conflicted/uncertain command must first be inspected against a real fresh GET.
    if (draft.conflict() || draft.uncertain()) {
      this.compareServer();
      return;
    }
    draft.succeeded(loaded.contentVersion);
    this.apply(loaded);
    this.error.set(null);
  }
  compareServer(): void {
    const loaded = this.loaded();
    if (!this.current() || !loaded || this.submitting() || this.comparing()) return;
    this.comparing.set(true);
    this.comparison.set(null);
    this.api
      .getPersonalCocktailContent(loaded.id)
      .pipe(
        takeUntil(this.routeReset),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.comparing.set(false)),
      )
      .subscribe({
        next: (snapshot) => {
          if (this.current() && snapshot.id === loaded.id) this.comparison.set(snapshot);
        },
        error: (error) => {
          if (this.current()) this.error.set(this.message(error));
        },
      });
  }
  useServer(): void {
    const fresh = this.comparison();
    if (
      !this.current() ||
      !fresh ||
      this.submitting() ||
      this.photoProcessing() ||
      !window.confirm(
        'Abandonner toute la saisie affichée et repartir de la version serveur vérifiée ?',
      )
    )
      return;
    this.draft()?.succeeded(fresh.contentVersion);
    this.apply(fresh);
    this.comparison.set(null);
    this.error.set(null);
    this.success.set(
      'Version serveur chargée. Tu peux maintenant saisir une nouvelle modification.',
    );
  }
  blocked(): boolean {
    const draft = this.draft();
    return (
      !this.current() ||
      !draft ||
      this.loading() ||
      this.submitting() ||
      this.photoProcessing() ||
      !!draft.candidate() ||
      draft.conflict() ||
      draft.uncertain()
    );
  }
  submit(): void {
    const loaded = this.loaded();
    const draft = this.draft();
    if (!loaded || !draft || this.blocked()) return;
    this.form.updateValueAndValidity();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set(
        'Vérifie les champs indiqués : informations requises, mesures, doublons et alcool principal.',
      );
      const invalid = 'input.ng-invalid, textarea.ng-invalid, select.ng-invalid, app-ingredient-autocomplete.ng-invalid input';
      this.focusProblem([
        invalid,
        this.form.hasError('mainAlcohol') ? '[formControlName="mainAlcoholName"]' : '',
        '[data-invalid-unit] select[formControlName="unit"]',
        '[data-invalid-measure] input[formControlName="amount"]',
        '[data-invalid-degree] input[formControlName="abvOverride"]',
        '[data-invalid-row] app-ingredient-autocomplete input, [data-invalid-row] input[formControlName="ingredientName"]',
        this.form.controls.ingredients.hasError('duplicateCanonicalIngredient')
          ? '[data-duplicate-ingredient] app-ingredient-autocomplete input'
          : '',
      ]);
      return;
    }
    if (!this.hasChanges()) {
      this.cancel();
      return;
    }
    if (!draft.begin(this.draftValue())) return;
    const submittedName = this.form.controls.name.value;
    this.submitting.set(true);
    this.error.set(null);
    this.success.set(null);
    this.api
      .replacePersonalCocktailContent(loaded.id, {
        ...editContent(this.form.getRawValue()),
        ...(this.photoJpeg() !== undefined ? { photoJpeg: this.photoJpeg() } : {}),
        expectedContentVersion: this.version,
        ...(this.accessVersion !== undefined ? { expectedAccessVersion: this.accessVersion } : {}),
      })
      .pipe(
        takeUntil(this.routeReset),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          draft.requestEnded();
          this.submitting.set(false);
        }),
      )
      .subscribe({
        next: (saved) => {
          if (!this.current() || saved.id !== loaded.id) return;
          draft.succeeded(saved.contentVersion);
          this.apply(saved);
          this.comparison.set(null);
          this.success.set(
            saved.contentVersion === loaded.contentVersion
              ? 'Aucune modification : la recette est inchangée.'
              : 'Recette enregistrée.',
          );
          void this.router.navigate(['/cocktails', saved.slug]);
        },
        error: (error) => {
          if (!this.current()) return;
          draft.rejected(error);
          this.nameAvailability()?.identifiedConflict(error, submittedName);
          if (
            error instanceof HttpErrorResponse &&
            error.status === 409 &&
            error.error?.code !== 'COCKTAIL_NAME_TAKEN'
          )
            draft.conflict.set(true);
          this.error.set(this.message(error));
          this.focusProblem(
            error instanceof HttpErrorResponse && error.error?.code === 'COCKTAIL_NAME_TAKEN'
              ? ['input[formControlName="name"]']
              : [],
          );
        },
      });
  }
  private focusProblem(selectors: string[]): void {
    afterNextRender(() => {
      const host = this.host.nativeElement;
      const form = host.querySelector('.cocktail-form');
      const target = selectors.filter(Boolean)
        .map((selector) => form?.querySelector<HTMLElement>(selector))
        .find((element) => element && !element.matches(':disabled')) ??
        host.querySelector<HTMLElement>('.submit-error');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.({ block: 'center' });
    }, { injector: this.injector });
  }
  duplicateIngredient(index: number): boolean {
    const rows = this.form.controls.ingredients.controls;
    const slug = toSlug(rows[index].controls.ingredientName.value);
    return !!slug && rows.slice(0, index).some((row) => toSlug(row.controls.ingredientName.value) === slug);
  }
  cancel(): void {
    if (!this.submitting())
      void this.router.navigate(
        this.loaded() ? ['/cocktails', this.loaded()!.slug] : ['/cocktails'],
      );
  }
  loadOrganization(): void {
    if (this.workspace.current()?.kind === 'SHARED') return;
    const loaded = this.loaded();
    if (!this.current() || !loaded || this.organization() || this.organizationLoading()) return;
    this.organizationLoading.set(true);
    this.organizationError.set(null);
    this.api
      .getPersonalCocktail(loaded.slug)
      .pipe(
        takeUntil(this.routeReset),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.organizationLoading.set(false)),
      )
      .subscribe({
        next: (recipe) => {
          if (!this.current()) return;
          if (recipe.id !== loaded.id || recipe.slug !== loaded.slug) {
            this.organizationError.set(
              'La recette reçue ne correspond pas. Recharge explicitement la page.',
            );
            return;
          }
          this.organization.set(recipe);
        },
        error: (error) => {
          if (this.current()) this.organizationError.set(this.message(error));
        },
      });
  }
  onOrganizationUpdated(result: CocktailOrganizationResult): void {
    this.organization.update((recipe) => (recipe ? { ...recipe, ...result } : null));
  }
  canLeave(): boolean {
    return (this.draft()?.canLeave() ?? true) && (this.organizationEditor()?.canLeave() ?? true) &&
      (this.photoJpeg() === undefined || this.submitting() ||
        window.confirm('Quitter ce formulaire ? Le changement de photo n’est pas dans le brouillon.'));
  }
  @HostListener('window:beforeunload', ['$event'])
  beforeUnload(event: BeforeUnloadEvent): void {
    this.draft()?.beforeUnload(event);
    if (this.photoJpeg() !== undefined) event.preventDefault();
  }
  ingredientSelected(index: number, value: IngredientSuggestion): void {
    this.catalog.set(value.slug, value.defaultAbv);
    const line = this.form.controls.ingredients.at(index);
    line.patchValue({ ingredientName: value.name, ingredientDefaultAbv: value.defaultAbv });
  }
  ingredientRenamed(index: number, name: string): void {
    this.form.controls.ingredients
      .at(index)
      .controls.ingredientDefaultAbv.setValue(this.catalog.get(toSlug(name)) ?? null);
  }
  knownIngredient(name: string): boolean {
    return this.catalog.has(toSlug(name));
  }
  modeChanged(index: number): void {
    const line = this.form.controls.ingredients.at(index);
    if (line.controls.abvMode.value !== 'OVERRIDE') line.controls.abvOverride.setValue(null);
    line.updateValueAndValidity();
  }
  unitChanged(index: number): void {
    const line = this.form.controls.ingredients.at(index);
    if (line.controls.unit.value === 'TOP_UP') line.controls.amount.setValue(null);
  }
  garnishUnitChanged(index: number): void {
    const line = this.form.controls.garnishes.at(index);
    if (!line.controls.unit.value) line.controls.amount.setValue(null);
  }
  alcoholOptions(): string[] {
    return alcoholicEditIngredients(this.form.getRawValue().ingredients);
  }
  addIngredient(): void {
    if (this.form.controls.ingredients.length < 50)
      this.form.controls.ingredients.push(editIngredient(this.fb));
  }
  addGarnish(): void {
    if (this.form.controls.garnishes.length < 20)
      this.form.controls.garnishes.push(editGarnish(this.fb));
  }
  addStep(): void {
    if (this.form.controls.steps.length < 30) this.form.controls.steps.push(editStep(this.fb));
  }
  remove(kind: 'ingredients' | 'garnishes' | 'steps', index: number): void {
    const rows = this.form.controls[kind];
    if (rows.length > (kind === 'garnishes' ? 0 : 1)) rows.removeAt(index);
  }
  move(kind: 'ingredients' | 'garnishes' | 'steps', index: number, delta: number): void {
    const rows: FormArray = this.form.controls[kind];
    if (index + delta < 0 || index + delta >= rows.length) return;
    const row = rows.at(index);
    rows.removeAt(index, { emitEvent: false });
    rows.insert(index + delta, row);
    // Controls retain their identity; focus remains on the moving row's button.
  }
  private message(error: unknown): string {
    if (!(error instanceof HttpErrorResponse))
      return 'Réponse abandonnée ou indisponible. Vérifie ta session avant de poursuivre.';
    if (error.status === 409 && error.error?.code === 'COCKTAIL_NAME_TAKEN')
      return 'Ce nom est déjà utilisé dans cet espace, éventuellement par une recette en corbeille même après 30 jours. Ta saisie est conservée ; choisis explicitement un autre nom.';
    if (error.status === 409)
      return 'La recette ou le catalogue a changé. Ta saisie est conservée ; compare la version serveur avant toute nouvelle intention.';
    if (error.status === 404)
      return this.workspace.current()?.kind === 'SHARED'
        ? 'Cette recette n’est plus disponible dans cet espace.'
        : 'Cette recette n’est plus disponible dans ton carnet personnel.';
    if (error.status === 401 || error.status === 403)
      return 'La session ou son autorisation n’est plus valide. Reconnecte-toi avant de poursuivre.';
    if (error.status === 400)
      return 'Certaines informations sont invalides. Vérifie les mesures, les degrés et l’alcool principal.';
    return 'Résultat indisponible. Ta saisie est conservée ; vérifie le serveur avant toute nouvelle action.';
  }
}
