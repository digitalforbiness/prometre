# Prométré — maquette

Maquette de démonstration de Prométré, l'assistant du métreur en menuiserie : saisie des chantiers et des repères, puis génération des documents CU, DP, FPC, CO, CC et PL en PDF.

Application statique (HTML, CSS, JavaScript), sans serveur ni base de données. Les chantiers sont enregistrés dans le navigateur de chaque utilisateur (IndexedDB) et ne sont ni partagés ni envoyés en ligne. L'export JSON permet d'en transmettre une copie.

## Lancer en local

```sh
python3 -m http.server 4173 --bind 127.0.0.1
```

Puis ouvrir http://127.0.0.1:4173. L'ouverture directe de `index.html` par double clic ne fonctionne pas : un serveur web est nécessaire.

## Bibliothèques

Génération PDF avec pdf-lib et aperçu avec PDF.js, servis localement depuis `vendor/` avec leurs licences.
