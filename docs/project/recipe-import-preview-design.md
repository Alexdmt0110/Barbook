# Import de recettes — premier aperçu local

Le fichier privé est un tableau JSON de 1 à 100 objets au format de création Barbook (1 Mio au maximum). Les notes restent la source de référence : le lot normalisé ne doit jamais inventer un dosage, un verre ou une méthode. Les champs obligatoires manquants empêchent une fiche d'être déclarée valide. Garder les essais non finalisés hors du lot d'enregistrement.

Après compilation du backend, depuis backend, lancer `node scripts/preview-recipe-import.cjs /chemin/prive/recettes.json`. Le résultat liste les fiches et les erreurs par numéro, y compris les collisions de noms canoniques et de slugs dans le même lot. Le contrôle utilise le DTO et les fonctions métier existantes. Il ne consulte ni workspace ni base et ne crée aucune recette. Les doublons avec un carnet existant, les réservations après mise en corbeille et les droits restent à vérifier via le serveur.

Pour l'étape suivante : afficher la destination Personnel ou Bar avant confirmation, vérifier les noms via l'API du workspace choisi, réutiliser les contrôles d'accès et l'écriture de création existants, laisser les collisions intactes et rapporter résultat par résultat. Un résultat HTTP incertain doit être inspecté avant toute nouvelle tentative. Les recettes privées ou leur aperçu ne doivent pas être commités.
