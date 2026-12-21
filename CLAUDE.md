# Studio de contenu multi-marques

Application web personnelle (un seul utilisateur) qui gère plusieurs marques sur YouTube, Instagram et TikTok, et aide à créer du contenu : dashboard et stratégie, veille de sujets, scripts, titres, miniatures, visuels vidéo, bibliothèque de références.

**Source de vérité : `docs/cahier-des-charges.md`.** Lis-le en entier avant toute tâche importante. En cas de doute ou de contradiction, le cahier des charges l'emporte ; signale la contradiction au lieu de trancher seul.

## Façon de travailler

- Avance étape par étape selon la section « Plan de construction sur 8 semaines ». Ne commence une étape que lorsque les critères d'acceptation de la précédente sont remplis.
- Livre des tranches verticales utilisables (migration SQL, logique, écran), pas des couches isolées.
- Avant chaque étape : propose un plan court (fichiers, migrations, dépendances) et attends mon accord.
- Après chaque étape : liste les critères d'acceptation cochés, ce qui reste, et les points « à confirmer » rencontrés.
- Demande avant d'ajouter une dépendance qui n'est pas dans la stack du cahier des charges.
- Les points marqués « à confirmer » dans le cahier des charges doivent être vérifiés dans la documentation officielle au moment de coder le connecteur concerné.

## Stack

Next.js (App Router, TypeScript strict), Tailwind CSS + shadcn/ui, Supabase (Postgres + pgvector, Storage, Auth, pg_cron), API Claude, embeddings Voyage AI, Recharts, zod. Hébergement Vercel + Supabase.

## Règles non négociables

- **Cloisonnement par marque** : toute donnée métier porte `brand_id`, toute requête est filtrée par marque, RLS activée sur chaque table via `brand_members`.
- **Évolutivité** : chaque outil vit dans `modules/<id>/` avec un `manifest.ts` inscrit au registre `core/modules/registry.ts`. Chaque plateforme implémente `PlatformAdapter` dans `platforms/<plateforme>/`. Un outil ne lit jamais les tables d'un autre outil : il passe par `getBrandContext()` ou les services du `core`.
- **API officielles uniquement**, aucun scraping.
- **Quotas** : tout appel YouTube passe par le compteur `api_usage` ; les jobs s'arrêtent avant le dépassement.
- **Jamais de chiffre ni de preuve inventés** dans ce que l'IA produit : emplacement entre crochets, et vérification par le code des nombres cités dans les bilans.
- **Prompts** : un fichier versionné par prompt dans `prompts/`, appelé via `runPrompt()`, sortie JSON validée par zod, chaque appel journalisé dans `llm_calls`.
- **Modèles Claude** définis dans la configuration (`claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`), jamais en dur dans le code.
- **Vues YouTube** : ne jamais mélanger dans une même base de comparaison des vidéos publiées avant et après le 24 août 2026 ; utiliser les vues engagées pour les chaînes de la marque.
- **Secrets** : uniquement dans les variables d'environnement (`.env.local`, jamais commité). Jetons OAuth chiffrés en base, jamais envoyés au navigateur.

## Conventions

- Interface en français. Code, noms de tables, de fichiers et commentaires en anglais.
- Migrations SQL dans `supabase/migrations/`, une par changement, jamais modifiées après application.
- Les calculs (score de surperformance, pondération niche/marque, score d'opportunité, lift) sont des fonctions pures dans `core/analytics/`, couvertes par des tests unitaires.
- Commits courts et fréquents, un sujet par commit.

## Structure cible

```
/app                    écrans Next.js
/modules/<outil>        manifest, écrans, actions serveur, prompts, jobs
/platforms/<plateforme> connecteurs (PlatformAdapter)
/core                   cerveau de marque, moteur d'analyse, LLM, embeddings, jobs, quotas
/prompts                gabarits de prompts versionnés
/supabase/migrations    schéma SQL
/docs                   cahier des charges
```

## Commandes

- `npm run launch` (ou `Demarrer-le-studio.*`) : lanceur local en un clic (`scripts/launch.mjs`) : base, `.env.local`, compte local, build, app + worker.
- `npm run dev` : serveur de développement ; `npm run worker` : boucle locale qui appelle `/api/worker` (remplace pg_cron).
- `npm run build` : build de production (rediriger la sortie vers un fichier, ne pas la couper avec `head`).
- `npm run typecheck`, `npm run lint`, `npm test` (Vitest) : à lancer avant chaque commit.
- `npm run db:start`, `npm run db:reset` (applique toutes les migrations), `npm run db:test` (tests pgTAP dans `supabase/tests/`).
- `npm run db:types` : régénère `core/db/types.ts` après une migration.
- `npm run user:create -- <email> <mot de passe>` : crée un utilisateur (pas d'inscription publique).
