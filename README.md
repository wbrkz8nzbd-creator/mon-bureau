# Mon bureau

Tableau de bord professionnel : réponses Gmail prêtes à envoyer, to do reliée à Google Agenda, versions PowerPoint mises à jour ensemble.

- `docs/` : le site servi par GitHub Pages (généré, ne pas modifier à la main)
- `app/` : l'interface et le moteur ; `web/` : la connexion Google
- `./construire.sh` régénère `docs/` après une modification
- `cd tests && npm install && node test.js && node web.js && node vue.js` lance les tests (`pip install python-pptx` requis)

Mise en route : ouvrir `guide.html` sur le site. Aucune donnée personnelle n'est stockée dans ce dépôt.
