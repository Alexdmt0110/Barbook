import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { WorkspaceContext } from '../../core/workspaces/workspace-context';

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class Home {
  private readonly workspace = inject(WorkspaceContext);
  readonly shared = computed(() => this.workspace.current()?.kind === 'SHARED');
  readonly title = computed(() => this.shared() ? (this.workspace.current()?.name ?? 'Mon bar') : 'Mon carnet');
  readonly shortcuts = computed(() => this.shared()
    ? [
        { path: '/cocktails', label: 'Recettes du bar', description: 'Consulter et ajouter des recettes.' },
        { path: '/inventory', label: 'Stock du bar', description: 'Voir les quantités et enregistrer les mouvements.' },
        { path: '/batch-plans', label: 'Plans de batch', description: 'Calculer les quantités à préparer.' },
      ]
    : [
        { path: '/cocktails', label: 'Ouvrir mon carnet', description: 'Retrouver mes recettes et en ajouter.' },
        { path: '/folders', label: 'Organiser mes dossiers', description: 'Classer les recettes par thème ou par carte.' },
        { path: '/trash', label: 'Retrouver une recette supprimée', description: 'Consulter la corbeille du carnet.' },
      ]);

}
