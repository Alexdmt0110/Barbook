import { BarCreate } from './bar-create';
import { WorkspaceSettings } from './workspace-settings';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { finalize, timeout } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { WorkspaceContext } from './workspace-context';

interface BarReference {
  id: string;
  name: string;
  kind: 'SHARED';
  accessVersion: number;
}
interface BarPage {
  items: BarReference[];
  total: number;
  page: number;
  pageSize: number;
}

@Component({
  selector: 'app-workspace-switcher',
  imports: [WorkspaceSettings, BarCreate],
  template: `
    @if (auth.snapshot()) {
      <section aria-labelledby="workspace-heading">
        <div class="spaces-list-heading">
          <h3 id="workspace-heading">{{ settingsOpen() ? 'Paramètres de ' + workspace.current()?.name : 'Mes espaces' }}</h3>
          @if (!settingsOpen() && !barCreation.editing() && !loading() && !error()) {
            <button type="button" class="bb-button bb-button--primary"
              [disabled]="workspace.pendingCommands() > 0 || workspace.transitioning()"
              (click)="barCreation.start()">+ Nouvel espace</button>
          }
        </div>
        @if (settingsOpen()) {
          <button type="button" class="bb-button bb-button--ghost" (click)="settingsOpen.set(false)">← Mes espaces</button>
          <app-workspace-settings (saved)="load(true)" />
        } @else {
        <ul aria-label="Mes espaces">
          @if (auth.snapshot(); as session) {
            <li class="shared-row">
              <button type="button" class="bb-button space-row"
                [attr.aria-pressed]="workspace.current()?.kind === 'PERSONAL'"
                [disabled]="workspace.transitioning() || workspace.pendingCommands() > 0"
                (click)="select(session.workspaceId)">
                <span>Personnel <small>· privé</small></span>
                @if (workspace.current()?.kind === 'PERSONAL') { <span aria-hidden="true">✓</span> }
              </button>
            </li>
          }

          @for (bar of bars(); track bar.id) {
            <li>
              <button
                type="button"
                class="bb-button space-row"
                [attr.aria-pressed]="workspace.current()?.id === bar.id"
                [disabled]="workspace.transitioning() || workspace.pendingCommands() > 0"
                (click)="select(bar.id)"
              >
                <span>{{ bar.name }}</span>
                @if (workspace.current()?.id === bar.id) { <span aria-hidden="true">✓</span> }
              </button>
              @if (workspace.current()?.id === bar.id && workspace.canManage()) {
                <button type="button" class="bb-button bb-button--ghost space-settings"
                  [attr.aria-label]="'Paramètres de ' + bar.name" (click)="settingsOpen.set(true)">⚙</button>
              }
            </li>
          }
        </ul>
        @if (loading()) { <p role="status">Chargement des espaces…</p> }
        @if (!loading() && total() === 0 && !error()) {
          <p>Tu n’as pas encore d’espace partagé.</p>
        }
        @if (bars().length < total()) {
          <button
            type="button"
            class="bb-button bb-button--ghost"
            [disabled]="loading()"
            (click)="load(false)"
          >
            Voir les autres espaces
          </button>
        }
        @if (error()) {
          <p role="alert">{{ error() }}</p>
          <button
            type="button"
            class="bb-button bb-button--ghost"
            [disabled]="loading()"
            (click)="load(true)"
          >
            Actualiser la liste
          </button>
        }
        @if (workspace.memoryOnly()) {
          <p role="status">
            La sélection reste seulement en mémoire. Elle peut être perdue à l’actualisation.
          </p>
        }
        @if (workspace.transitioning()) {
          <p role="status">Vérification et ouverture de l’espace…</p>
        }
        }
        <app-bar-create
          #barCreation
          [externalTrigger]="true"
          [hidden]="settingsOpen() || loading() || !!error()"
          [first]="total() === 0"
          (created)="load(true)"
          (open)="select($event, barCreation)"
        />
      </section>
    }
  `,
  styles: `
    section {
      margin-block-start: var(--space-3);
    }
    h3 { margin: 0; font-size: 1rem; }
    .spaces-list-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; }
    .space-row { justify-content: space-between; width: 100%; text-align: start; }
    .space-row small { color: var(--color-text-muted); }
    .shared-row { display: flex; gap: .35rem; }
    .space-settings { flex: 0 0 44px; padding: 0; }
    ul {
      list-style: none;
      padding: 0;
      display: grid;
      gap: var(--space-2);
    }
    li,
    button {
      min-width: 0;
      max-width: 100%;
      overflow-wrap: anywhere;
    }
    [aria-pressed='true'] {
      border-color: var(--color-accent);
      background: var(--color-accent-soft);
    }
  `,
})
export class WorkspaceSwitcher {
  readonly opened = input(false);
  readonly changed = output<void>();
  readonly auth = inject(AuthService);
  readonly workspace = inject(WorkspaceContext);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  readonly bars = signal<BarReference[]>([]);
  readonly loading = signal(false);
  readonly settingsOpen = signal(false);
  readonly total = signal(0);
  readonly error = signal<string | null>(null);
  private page = 0;
  private requestGeneration = 0;
  constructor() {
    effect(() => {
      const session = this.auth.snapshot();
      if (!session) {
        this.requestGeneration++;
        this.bars.set([]);
        this.total.set(0);
        this.loading.set(false);
        this.error.set(null);
      } else if (this.opened()) this.load(true);
      else this.settingsOpen.set(false);
    });
  }
  load(reset: boolean): void {
    if (!this.auth.isAuthenticated() || this.workspace.transitioning()) return;
    const auth = this.auth.snapshot();
    const generation = ++this.requestGeneration;
    const page = reset ? 1 : this.page + 1;
    if (reset) {
      this.bars.set([]);
      this.total.set(0);
    }
    this.loading.set(true);
    this.error.set(null);
    this.http
      .get<BarPage>('/api/workspaces', { params: { kind: 'SHARED', page, pageSize: 25 } })
      .pipe(
        timeout(15000),
        takeUntilDestroyed(this.destroy),
        finalize(() => {
          if (generation === this.requestGeneration) this.loading.set(false);
        }),
      )
      .subscribe({
        next: (result) => {
          if (generation !== this.requestGeneration || auth !== this.auth.snapshot()) return;
          this.page = page;
          const combined = reset ? result.items : [...this.bars(), ...result.items];
          this.bars.set([...new Map(combined.map((bar) => [bar.id, bar])).values()]);
          this.total.set(result.total);
        },
        error: () => {
          if (generation === this.requestGeneration)
            this.error.set(
              'La liste des Bars n’est pas disponible. Aucun espace vide n’est supposé.',
            );
        },
      });
  }
  select(id: string, creation?: BarCreate): void {
    this.error.set(null);
    const from = this.router.url.split(/[?#]/, 1)[0];
    const target = from === '/cocktails' || from === '/trash' ? from : '/';
    this.workspace
      .select(id, async () => {
        const left = this.router.url === '/' || (await this.router.navigateByUrl('/'));
        return left && (target === '/' || (await this.router.navigateByUrl(target)));
      })
      .pipe(takeUntilDestroyed(this.destroy))
      .subscribe({
        next: (selected) => {
          if (selected) {
            creation?.cancel();
            this.changed.emit();
          }
        },
        error: (error) =>
          this.error.set(
            error instanceof Error
              ? error.message
              : 'Cet espace n’est pas accessible. La sélection précédente est conservée.',
          ),
      });
  }
}
