import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { finalize, tap } from 'rxjs';
import { BarAccent } from './bar-accent';
import { BarAccentPicker } from './bar-accent-picker';
import { SharedContext, WorkspaceContext } from './workspace-context';
import { WorkspaceMembers } from './workspace-members';

@Component({
  selector: 'app-workspace-settings',
  imports: [FormsModule, BarAccentPicker, WorkspaceMembers],
  template: `
    @if (workspace.current()?.kind === 'SHARED' && workspace.canManage()) {
      <form (ngSubmit)="save()">
        <label for="settings-workspace-name">Nom de l’espace</label>
        <input
          id="settings-workspace-name"
          name="name"
          maxlength="80"
          required
          [(ngModel)]="name"
          [readonly]="busy()"
        />
        <app-bar-accent-picker [(selected)]="accent" [disabled]="busy()" />
        <button
          type="submit"
          class="bb-button bb-button--primary"
          [disabled]="busy() || refreshNeeded() || !name.trim()"
        >
          Enregistrer les paramètres
        </button>
        @if (refreshNeeded()) {
          <button
            type="button"
            class="bb-button bb-button--ghost"
            [disabled]="busy()"
            (click)="reload()"
          >
            Vérifier les paramètres actuels
          </button>
        }
        @if (message()) {
          <p role="status">{{ message() }}</p>
        }
        @if (error()) {
          <p role="alert">{{ error() }}</p>
        }
      </form>
    }
    <app-workspace-members />
  `,
  styles: `
    form {
      display: grid;
      gap: 0.55rem;
      margin-block: 0.85rem;
    }
    input {
      min-height: 44px;
      padding: 0.5rem;
      border: 1px solid var(--color-border-strong);
      border-radius: var(--radius-control);
      color: inherit;
      background: var(--color-surface-solid);
    }
    p {
      margin: 0;
    }
  `,
})
export class WorkspaceSettings implements OnInit {
  readonly workspace = inject(WorkspaceContext);
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  readonly saved = output<void>();
  readonly busy = signal(false);
  readonly refreshNeeded = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  name = '';
  accent: BarAccent = 'AMBER';

  ngOnInit(): void {
    this.readCurrent();
  }

  private readCurrent(): void {
    const current = this.workspace.current();
    if (current) {
      this.name = current.name;
      this.accent = current.accentKey ?? 'AMBER';
    }
  }

  save(): void {
    const previous = this.workspace.current();
    const name = this.name.trim();
    if (
      previous?.kind !== 'SHARED' ||
      !this.workspace.canManage() ||
      this.busy() ||
      this.refreshNeeded() ||
      !name ||
      name.length > 80
    )
      return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    this.workspace
      .request(
        'settings',
        true,
        (url) =>
          this.http.post<SharedContext>(url, {
            name,
            accentKey: this.accent,
            expectedAccessVersion: previous.accessVersion,
          }),
        previous.accessVersion,
      )
      .pipe(
        tap((next) => this.workspace.acceptWorkspaceSettings(previous, next)),
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: () => {
          this.readCurrent();
          this.message.set('Paramètres enregistrés.');
          this.saved.emit();
        },
        error: (error: unknown) => {
          this.refreshNeeded.set(true);
          this.error.set(
            error instanceof HttpErrorResponse && error.status === 409
              ? 'L’espace a changé. Vérifie les paramètres actuels.'
              : 'Enregistrement non confirmé. Vérifie les paramètres avant de réessayer.',
          );
        },
      });
  }

  reload(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.workspace
      .verifyCurrentAccess()
      .pipe(
        takeUntilDestroyed(this.destroy),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: () => {
          this.readCurrent();
          this.refreshNeeded.set(false);
          this.error.set('');
          this.saved.emit();
        },
        error: () => this.error.set('Les paramètres restent indisponibles.'),
      });
  }
}
