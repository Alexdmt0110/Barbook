# Corbeille partagée et purge des recettes

Décisions validées : même délai de 30 jours dans Personnel et les espaces
partagés, une échéance par fiche. Les membres qui peuvent éditer une recette
peuvent la mettre en corbeille et la restaurer dans son espace. Le propriétaire
et les copropriétaires peuvent purger une fiche avant l’échéance, après
confirmation. Pas d’action « vider la corbeille » dans le premier incrément.

Le nom reste réservé jusqu’à la purge, puis redevient disponible. Dans le
même espace, le lien purgé ne doit plus jamais pointer vers une recette.
La fiche utilise le slug, tandis que le nom canonique constitue une autre
clé : l’unicité actuelle du nom reste inchangée pour les fiches présentes.
Une création après purge doit obtenir un autre slug. Une adresse encore
associée à une fiche présente prend toujours le chemin de conflit actuel.

## Contraintes pour l’implémentation

- Conserver une réservation avec uniquement l’espace et le slug lors de la
  suppression de la fiche. Empêcher sa réutilisation au niveau de la base,
  y compris par un binaire plus ancien. L’allocation d’une nouvelle adresse
  et la purge doivent être sérialisées dans l’espace, sans rejouer une
  création ni renommer la recette.
- Préserver les IDs et URL des fiches présentes et les préconditions de
  contenu et d’organisation. Une restauration concurrente et une purge
  doivent s’exclure dans la même transaction, et le résultat doit refléter
  les droits confirmés au moment de la mutation.
- Conserver les batchs tels qu’ils ont été enregistrés, avec la copie de
  la recette et l’identité de sa source historique. L’actuelle clé étrangère
  empêche la purge ; remplacer ce lien obligatoire par un lien courant
  détachable et laisser l’identité de provenance dans le batch. Ne jamais
  raccrocher un batch à une nouvelle recette qui porte le même nom.
- Exécuter la purge automatique par lots bornés, sans toucher aux fiches
  actives. Avant de l’activer sur une base réelle, faire un inventaire
  en lecture seule des lignes déjà expirées et vérifier sauvegarde et
  restauration. La migration de structure elle-même ne purge rien.
- Vérifier sur PostgreSQL jetable : purge manuelle selon les rôles,
  isolation des espaces, restaurations avant et après échéance, restauration
  et purge concurrentes, recréation du nom sans réallocation de l’ancienne
  URL, et lecture/recalcul d’un batch dont la source a été purgée.

La suppression des batchs eux-mêmes et l’archivage des articles de stock
restent distincts. Aucune purge de recette ne doit modifier les mouvements
d’inventaire.

## Exécution

La commande du serveur est `node dist/purge-cocktail-trash.js --apply`, avec
`BARBOOK_RECIPE_PURGE_ENABLED=1` et le même environnement de base de données
que le service Barbook. La commande refuse de tourner sans ces deux
indications. Elle traite jusqu’à 100 fiches par lancement et ne journalise
aucun nom. Pour OVH, prévoir un service systemd ponctuel et un timer horaire,
installés seulement après vérification des lignes expirées, de la sauvegarde
et des tests de restauration. Le déploiement de la migration n’active pas
ce timer. Sans timer, le délai de restauration reste appliqué et les
propriétaires peuvent purger manuellement.

Les exemples d’unités figurent dans `scripts/linux/examples`. L’environnement
`recipe-purge.env` doit préciser explicitement la cible PostgreSQL,
`FRONTEND_ORIGIN` et `BARBOOK_RECIPE_PURGE_ENABLED=1`. Éviter de recopier le
mot de passe existant : l’exemple en lit la valeur dans `barbook.env`.
Avant toute activation, vérifier les chemins réels et compter les fiches
expirées avec une requête de lecture. Les sauvegardes déjà créées restent
soumises à leur politique de rétention.
