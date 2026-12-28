# Barbook

Barbook est une application web de gestion de recettes de cocktails.
La version de production est accessible sur [barbook.melioria.fr](https://barbook.melioria.fr).

## Fonctionnalités

- Créer, modifier, rechercher et classer ses recettes de cocktails.
- Consulter les ingrédients et les étapes de préparation.
- Organiser son carnet personnel avec des dossiers et des tags.
- Travailler dans un espace partagé et y gérer un inventaire et des préparations en lot.

## Structure et développement

| Emplacement | Rôle |
| --- | --- |
| [frontend/](frontend/) | Interface Angular |
| [backend/](backend/) | API NestJS, modèle Prisma et migrations PostgreSQL |
| [e2e/](e2e/) | Tests de bout en bout |
| [docs/](docs/) | Documentation du projet et de l’exploitation |
| [docker-compose.yml](docker-compose.yml) | Services de développement local |

Pour préparer une instance de développement, voir le
[guide local Windows](docs/ops/windows-beta.md).

## Déploiement en production

Barbook tourne sur un VPS OVH avec Nginx, systemd et PostgreSQL.

- **Mises à jour ordinaires :** une fois le mode automatique activé, GitHub Actions
  déploie le commit courant de `main` après la CI, les tests d’intégration et l’audit
  des dépendances. Aucun clic n’est nécessaire pour ces déploiements.
- **Migrations PostgreSQL :** le VPS les refuse sur le canal automatique. Utiliser
  le workflow manuel **Deploy Barbook** avec l’option migrations et l’approbation
  de l’environnement `production` après validation de la migration.

### Configuration et dépannage

- [Configuration unique du déploiement automatique](docs/ops/barbook-automatic-releases.md) :
  clé dédiée, environnement `production-auto`, activation et premier essai.
- [Guide d’exploitation du VPS](docs/ops/barbook-vps-release.md) :
  installation, déploiement manuel, sauvegarde et reprise après échec.
