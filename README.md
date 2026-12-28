# Studio de contenu multi-marques

Application personnelle pour gérer plusieurs marques sur YouTube, Instagram et TikTok et créer du contenu à partir de données réelles : dashboard et stratégie, veille de sujets, scripts, titres, miniatures, plans visuels, bibliothèque de références, apprentissage et bilans.

- Cahier des charges : [`docs/cahier-des-charges.md`](docs/cahier-des-charges.md)
- Instructions pour Claude Code : [`CLAUDE.md`](CLAUDE.md)

## Démarrage en un double-clic

1. Installer une seule fois :
   - [Node.js](https://nodejs.org/fr/download) (version LTS) ;
   - [Docker Desktop](https://www.docker.com/products/docker-desktop/), à lancer une première fois après l'installation.
2. Télécharger le projet : bouton **Code › Download ZIP** sur GitHub, puis décompresser. Tu peux aussi utiliser `git clone`.
3. Double-cliquer sur le lanceur de ton système :
   - Windows : `Demarrer-le-studio.bat` ;
   - macOS : `Demarrer-le-studio.command`. Si macOS bloque le fichier, fais un clic droit › Ouvrir ;
   - Linux : `demarrer-le-studio.sh`.

Le lanceur s'occupe de tout, et chaque relance reprend là où il en était :
- installation des dépendances ;
- démarrage de Docker et de la base de données locale, puis migrations ;
- création de `.env.local` avec des secrets générés ;
- création du compte local `moi@studio.local` ;
- compilation de l'application, puis démarrage de l'application et du worker ;
- ouverture de http://localhost:3000 dans le navigateur.

Sur la page de connexion, l'identifiant et le mot de passe sont déjà remplis : il suffit de cliquer sur « Se connecter ».

Le premier démarrage prend 5 à 15 minutes, le temps que Docker télécharge environ 2 Go. Les suivants prennent quelques secondes.

Laisse la fenêtre du lanceur ouverte pendant que tu utilises le studio ; la fermer arrête l'application. Pour ajouter tes clés d'API, ouvre `.env.local` avec un éditeur de texte, remplis les valeurs, puis relance le lanceur.

## Installation manuelle

### Prérequis

- Node.js 20 ou plus récent
- Docker (pour Supabase en local)
- La CLI Supabase est fournie par `npx supabase` (dépendance de développement)

### Étapes

1. Installer les dépendances :

   ```bash
   npm install
   ```

2. Démarrer Supabase et appliquer les migrations :

   ```bash
   npm run db:start
   ```

   ```bash
   npm run db:reset
   ```

3. Créer `.env.local` à partir de `.env.example`.
   - `npx supabase status` donne `NEXT_PUBLIC_SUPABASE_ANON_KEY` (anon key) et `SUPABASE_SERVICE_ROLE_KEY` (service_role key).
   - Générer les deux secrets :

   ```bash
   openssl rand -base64 32
   ```

   (valeur de `TOKEN_ENCRYPTION_KEY`)

   ```bash
   openssl rand -hex 32
   ```

   (valeur de `CRON_SECRET`)

4. Créer ton compte (pas d'inscription publique) :

   ```bash
   npm run user:create -- ton@email.fr un-mot-de-passe-solide
   ```

5. Lancer l'application et, dans un second terminal, le worker des tâches de fond :

   ```bash
   npm run dev
   ```

   ```bash
   npm run worker
   ```

6. Ouvrir http://localhost:3000, se connecter, créer une première marque.
   La première personne qui crée une marque devient administratrice (accès aux réglages globaux : quotas, coûts IA, tâches).

Sans aucune clé d'API, l'application fonctionne déjà : marques, studio, briefs, bibliothèque (sans indexation), règles, tests A/B, bilans hebdomadaires en mode données seules. La page **Réglages globaux › Configuration** indique ce qui manque, et les fonctions concernées sont désactivées avec un message.

## Clés d'API à ajouter

Toutes vont dans `.env.local` (jamais commité). Redémarrer `npm run dev` après modification.

| Service | Variables | Ce que ça débloque |
| --- | --- | --- |
| Anthropic | `ANTHROPIC_API_KEY` | Scripts, titres, miniatures, plans visuels, identités, sujets, bilans rédigés |
| Gemini | `GEMINI_API_KEY` | Import d'une vidéo YouTube par lien dans la bibliothèque : script, accroche, structure, style visuel |
| Voyage AI | `VOYAGE_API_KEY` | Embeddings : recherche dans la bibliothèque, quasi-doublons de titres, proximité de niche |
| Google Cloud | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_API_KEY` | Connexion des chaînes YouTube (Data API v3 + Analytics API) et chaînes suivies |
| Meta for Developers | `META_APP_ID`, `META_APP_SECRET`, `META_CONFIG_ID` | Comptes Instagram professionnels et Business Discovery |
| TikTok for Developers | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` | Login Kit + Display API |
| TikTok API for Business | `TIKTOK_BUSINESS_APP_ID`, `TIKTOK_BUSINESS_SECRET` | Statistiques détaillées des comptes Business |

URL de redirection OAuth à déclarer dans chaque console (remplacer `APP_URL` par l'URL réelle) :

- `APP_URL/api/oauth/youtube/callback`
- `APP_URL/api/oauth/instagram/callback`
- `APP_URL/api/oauth/tiktok/callback`
- `APP_URL/api/oauth/tiktok-business/callback`

Portées demandées :

- YouTube : `youtube.readonly`, `yt-analytics.readonly`.
- Instagram : `instagram_basic`, `instagram_manage_insights`, à cocher dans la configuration « API setup with Unified login » de l'app Meta (son identifiant va dans `META_CONFIG_ID`).
- TikTok : `user.info.basic`, `user.info.profile`, `user.info.stats`, `video.list`.

Les modèles Claude se règlent dans `.env.local` (`CLAUDE_MODEL_OPUS`, `CLAUDE_MODEL_SONNET`, `CLAUDE_MODEL_HAIKU`) ou dans **Réglages globaux › Modèles**.

## Mise en production (Vercel + Supabase)

1. Créer le projet Supabase, puis lier et pousser le schéma :

   ```bash
   npx supabase link --project-ref <ref>
   ```

   ```bash
   npm run db:push
   ```

2. Sur Vercel, définir toutes les variables de `.env.example`, avec `APP_URL` égale à l'URL du site.
3. Dans l'éditeur SQL de Supabase, enregistrer l'adresse du worker et son secret dans Vault. pg_cron appelle alors le worker chaque minute et planifie les tâches quotidiennes, hebdomadaires et mensuelles :

   ```sql
   select vault.create_secret('https://<ton-app>.vercel.app/api/worker', 'worker_url');
   select vault.create_secret('<valeur de CRON_SECRET>', 'cron_secret');
   ```

4. Créer ton compte avec `npm run user:create`, en pointant `.env.local` vers le projet distant, ou depuis le tableau de bord Supabase (Authentication › Add user).

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run launch` | Lanceur complet (ce que font les fichiers Demarrer-le-studio) |
| `npm run dev` | Serveur de développement |
| `npm run build` / `npm start` | Build et serveur de production |
| `npm run worker` | Appelle `/api/worker` chaque minute (remplace pg_cron en local) |
| `npm run typecheck` | TypeScript strict |
| `npm run lint` | ESLint |
| `npm test` | Tests unitaires (calculs, prompts, contrôles) |
| `npm run db:test` | Tests SQL : cloisonnement par marque (RLS), catalogue partagé, quotas |
| `npm run db:reset` | Recrée la base locale et applique toutes les migrations |
| `npm run db:types` | Régénère `core/db/types.ts` |
| `npm run user:create -- <email> <mdp>` | Crée un utilisateur |

## Points « à confirmer » à vérifier lors de la configuration

Ces points dépendent de la documentation officielle au moment de brancher chaque API. Le code les gère sans planter (métrique absente → ignorée, signalée dans les limites du connecteur) :

- **YouTube Analytics** : nom de la métrique des vues engagées (ancienne définition des vues), disponibilité des impressions et du taux de clic par vidéo, format du taux (pourcentage ou ratio).
- **YouTube Data API** : accès à `fileDetails` (dimensions de la vidéo), réservé au propriétaire. Sans lui, Shorts/longs sont distingués par la durée.
- **Instagram** : version de la Graph API (`META_GRAPH_VERSION`), noms des métriques d'insights par type de média, vues disponibles via Business Discovery.
- **TikTok API for Business** : endpoints et noms de champs des statistiques.
