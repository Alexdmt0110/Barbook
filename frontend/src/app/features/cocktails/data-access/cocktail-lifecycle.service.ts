import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { WorkspaceContext } from '../../../core/workspaces/workspace-context';
import { RecipeLifecycle, TrashPage } from './cocktail-lifecycle.models';
export type { RecipeLifecycle, TrashPage } from './cocktail-lifecycle.models';

@Injectable({ providedIn: 'root' })
export class CocktailLifecycleService {
  private readonly http = inject(HttpClient);
  private readonly workspace = inject(WorkspaceContext);

  private path(id: string) {
    return `cocktails/id/${encodeURIComponent(id)}`;
  }

  get(id: string) {
    const path = `${this.path(id)}/lifecycle`;
    const send = (url: string) => this.http.get<RecipeLifecycle>(url);
    return this.workspace.current()?.kind === 'SHARED'
      ? this.workspace.request(path, false, send)
      : send(`/api/${path}`);
  }

  list(page: number) {
    const path = 'cocktails/trash/entries';
    const send = (url: string) => this.http.get<TrashPage>(url, { params: { page, pageSize: 20 } });
    return this.workspace.current()?.kind === 'SHARED'
      ? this.workspace.request(path, false, send)
      : send(`/api/${path}`);
  }

  change(state: RecipeLifecycle, restore: boolean) {
    const path = this.path(state.id);
    const send = (url: string, accessVersion?: number) => {
      const body = {
        expectedContentVersion: state.contentVersion,
        expectedOrganizationVersion: state.organizationVersion,
        ...(accessVersion !== undefined ? { expectedAccessVersion: accessVersion } : {}),
      };
      return restore
        ? this.http.post<RecipeLifecycle>(`${url}/restore`, body)
        : this.http.delete<RecipeLifecycle>(url, { body });
    };
    return this.workspace.current()?.kind === 'SHARED'
      ? this.workspace.request(path, true, send, state.accessVersion)
      : send(`/api/${path}`);
  }
  purge(state: RecipeLifecycle) {
    const path = `${this.path(state.id)}/purge`;
    const send = (url: string, accessVersion?: number) =>
      this.http.delete<void>(url, {
        body: {
          expectedContentVersion: state.contentVersion,
          expectedOrganizationVersion: state.organizationVersion,
          ...(accessVersion !== undefined ? { expectedAccessVersion: accessVersion } : {}),
        },
      });
    return this.workspace.current()?.kind === 'SHARED'
      ? this.workspace.request(path, true, send, state.accessVersion)
      : send(`/api/${path}`);
  }
}
