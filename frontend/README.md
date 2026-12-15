# APP DE CARTE INSTA — Frontend Web

Application d’administration de l’INSTA construite avec React, TypeScript, Vite et Bootstrap 5.

## Démarrage

```bash
npm install
cp .env.example .env.local
npm run dev
```

Le serveur Vite relaie `/api` et `/media` vers `http://127.0.0.1:8000` par défaut. Démarrer le backend Django séparément. Pour une autre adresse backend, modifier `VITE_BACKEND_ORIGIN` dans `.env.local`.

## Commandes

```bash
npm run dev      # serveur de développement
npm run lint     # analyse statique
npm run build    # vérification TypeScript et build de production
npm run preview  # prévisualisation du build
```

## Socle technique

- **React Bootstrap** pour les composants d’interface et **Bootstrap Icons** pour les icônes.
- **React Router** pour les routes de l’application.
- `src/shared/api/client.ts` centralise les requêtes vers l’API, les en-têtes JSON, les réponses vides et les erreurs HTTP.
- La session utilise les routes `/auth/login/`, `/auth/me/`, `/auth/refresh/` et `/auth/logout/`; les jetons sont conservés dans `sessionStorage`, renouvelés à la demande et révoqués côté serveur à la déconnexion.
- L’API reste la source de vérité pour les autorisations; masquer un lien dans l’interface ne remplace jamais le contrôle backend.
- Les fonctionnalités se développent sous `src/features/<module>/`; les composants et utilitaires partagés se trouvent sous `src/shared/`.

## Module Référentiels

Le menu donne accès aux fiches personnes, aux structures et à leurs appartenances/mandats, ainsi qu’aux types de cartes et à leurs champs dynamiques. La recherche et la pagination s’appuient sur les API Django; les droits affichés dans le menu dépendent du rôle connecté et les autorisations restent contrôlées par l’API.

Le contrat OpenAPI du backend est exposé à `/api/schema/` et sa documentation à `/api/docs/`.
