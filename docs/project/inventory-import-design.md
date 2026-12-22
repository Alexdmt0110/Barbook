# Import du stock

Objectif : préparer les références depuis l'inventaire Excel existant, sans ressaisie manuelle et sans faire passer un premier comptage pour une réception de fournisseur. La source privée reste hors du dépôt.

1. Lire le classeur et établir la correspondance avec les champs réellement pris en charge : produit, unité de suivi, conditionnement et quantité. Ne pas deviner d'unité ni convertir automatiquement des bouteilles, des cartons ou des volumes. Conserver les emplacements du comptage dans l'aperçu si la source permet d'expliquer un total.
2. Choisir explicitement le Bar et afficher un aperçu sans écriture : nouvelles références, références existantes, lignes ambiguës, doublons et éventuels écarts avec le stock courant. Aucun écrasement de quantité par défaut. Ne pas traiter une ligne vide comme un zéro.
3. Après confirmation, utiliser les contrôles d'accès, les écritures et les mouvements de stock existants. Séparer création d'une référence et initialisation du comptage, garantir une reprise sans double mouvement et montrer les résultats par ligne. Revalider les droits et la version du stock au moment d'écrire.
4. Qualifier avec un jeu anonymisé d'environ 300 références, des doublons et des valeurs ambiguës, puis valider le vrai classeur hors production avant l'import.
