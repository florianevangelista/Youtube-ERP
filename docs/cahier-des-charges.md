# Cahier des charges – Studio de contenu multi-marques

Dec 20, 2026 · @Florian

## Vue d’ensemble et principes

Une application web personnelle, pour un seul utilisateur, qui gère plusieurs marques et aide à créer du contenu vidéo à partir de données réelles. La v1 couvre tous les outils décrits ici et doit être livrée en 8 semaines, développée avec Claude Code.

### Le concept

- Une marque = un ensemble de comptes sur les réseaux : une chaîne YouTube, plus Instagram et TikTok en option. Une marque peut combiner n’importe quelles plateformes.
- L’utilisateur gère plusieurs marques en parallèle (prévoir 10 ou plus), par exemple une marque d’entreprise et une marque de projet personnel. Il passe de l’une à l’autre avec un sélecteur.
- Toutes les marques ont accès aux mêmes outils. Les outils font partie de l’application ; chaque marque les utilise avec son propre contexte.
- Les données d’une marque ne se mélangent jamais avec celles d’une autre : références, identités, veille, contenus, règles apprises.
- Une vue globale « toutes marques » résume les chiffres de chacune.

### Les outils de la v1

1. Dashboard et stratégie : vue d’ensemble, chiffres, analyses, conseils, stratégie.
2. Scripts : rédaction de scripts vidéo à partir d’un sujet, dans une identité d’écriture construite à partir de références.
3. Titres : suggestions de titres dans la même identité.
4. Miniatures : suggestions de concepts de miniatures.
5. Visuels vidéo : recommandations de visuels selon le script, le format et l’identité visuelle choisie.
6. Veille : surveillance de la niche de chaque marque, sujets qui performent, suggestions de sujets.
7. Bibliothèque : références visuelles, scripts, sujets, titres, etc., classées par plateforme, qui alimentent directement les autres outils.

### Principes directeurs

- Le cœur de l’app est le « cerveau de la marque » : identités, bibliothèque, niche, données de performance. Tous les outils le lisent via une seule fonction commune.
- Un objet central « Contenu » suit chaque vidéo de l’idée jusqu’aux statistiques. Il rend possible la boucle de retour : les résultats des vidéos publiées réalimentent les recommandations.
- Ne jamais optimiser uniquement les clics ou les vues. L’objectif est la satisfaction du spectateur (temps de visionnage, rétention, partages), selon ce que chaque plateforme récompense.
- Ce qu’on observe chez les concurrents montre des corrélations, pas des causes. Ce sont des hypothèses ; seuls les tests de l’utilisateur (A/B tests, Trial Reels, expériences) les confirment.
- Évolutivité : chaque outil est un module indépendant, chaque plateforme un connecteur indépendant. Ajouter un outil ou une plateforme ne doit jamais toucher au reste.
- Données officielles uniquement, aucun scraping. Les limites des API sont assumées et documentées.
- Interface en français. Code, noms de tables et commentaires en anglais.

## Architecture technique et évolutivité

Une stack simple et gérée, adaptée à un développeur solo qui travaille avec Claude Code : Next.js pour l’app, Supabase pour les données, l’API Claude pour l’intelligence.

```mermaid
flowchart TD
  A["Une marque (×N) : YouTube · Instagram · TikTok · comptes suivis"] --> B["Connecteurs de plateformes et tâches de fond"]
  B --> C["Moteur d'analyse : captures, score de surperformance, enrichissement Claude, comparaison intra-chaîne"]
  C --> D["Cerveau de la marque (getBrandContext) : identités · bibliothèque · règles apprises · performances"]
  D --> E["Modules : Dashboard · Veille · Scripts · Titres · Miniatures · Visuels vidéo · futurs modules"]
  E -- "résultats publiés" --> D
```

Chaque marque alimente son cerveau via les connecteurs et le moteur d’analyse ; chaque outil le lit, et les résultats des vidéos publiées y reviennent.

### Stack

| Couche | Choix | Rôle |
| --- | --- | --- |
| App et API | Next.js (App Router), TypeScript strict | Interface, routes serveur, actions serveur |
| Interface | Tailwind CSS + shadcn/ui | Composants |
| Base de données | Supabase Postgres + pgvector | Données, recherche par similarité |
| Fichiers | Supabase Storage | Miniatures, images de référence, exports |
| Authentification | Supabase Auth (un seul compte) + RLS | Accès, cloisonnement par marque |
| Tâches planifiées | pg\_cron + table `jobs` + route worker | Synchronisation, veille, analyses |
| IA | API Claude | Analyse, rédaction, vision |
| Embeddings | Voyage AI (recommandé par Anthropic), à confirmer au build | Empreintes de sens pour la similarité |
| Hébergement | Vercel (app) + Supabase (données) | Accès depuis ordinateur et mobile |

Modèles Claude, définis dans la configuration et jamais en dur dans le code :

- `claude-opus-5-5` : scripts, identité d’écriture, synthèses de stratégie.
- `claude-sonnet-5-5` : analyses, titres, concepts de miniatures, plans visuels, rapports.
- `claude-haiku-5-5` : enrichissement en masse des vidéos de la veille, classements simples.

### Structure du code

```
/app                    routes Next.js (écrans)
/modules/<outil>        un dossier par outil : manifest, écrans, actions serveur, prompts, jobs
/platforms/<plateforme> un connecteur par plateforme
/core                   cerveau de marque, moteur d'analyse, LLM, embeddings, jobs, quotas
/prompts                gabarits de prompts versionnés
/supabase/migrations    schéma SQL
/docs                   ce cahier des charges
```

### Modules (outils)

- Chaque outil vit dans `modules/<id>/` avec un `manifest.ts` : id, nom, entrée de menu, données de contexte requises, jobs qu’il enregistre, prompts utilisés, feature flag.
- Un registre (`core/modules/registry.ts`) charge les manifests pour construire le menu, les routes et les jobs. Ajouter un outil = ajouter un dossier et l’inscrire au registre.
- Un outil ne lit jamais directement les tables d’un autre outil. Il passe par `getBrandContext()` ou par les services du `core`.

### Fonction de contexte commune

`getBrandContext(brandId, needs)` renvoie uniquement ce que l’outil demande :

- `brand` : nom, niche, langue, plateformes connectées.
- `writingIdentity` et `visualIdentity` : versions actives.
- `library` : références les plus proches d’une requête (recherche par similarité), filtrables par type et plateforme.
- `learnedRules` : règles apprises, filtrées par plateforme, format et portée.
- `nicheBenchmarks` : vidéos qui surperforment, structures de titres gagnantes, traits de miniatures.
- `ownPerformance` : médianes, meilleures et pires vidéos de la marque.
- `platformKnowledge` : fiche statique sur ce que chaque algorithme récompense (section Moteur d’analyse).

Le résultat est mis en cache par marque et invalidé dès qu’une source change.

### Connecteurs de plateformes

Chaque plateforme implémente l’interface `PlatformAdapter` :

- `connect()`, `refreshToken()`, `capabilities` (métriques disponibles pour cette plateforme).
- `listOwnContent()`, `getOwnMetrics(id)`, `getRetention(id)` quand c’est disponible.
- `listTrackedContent(channel)`, `getPublicStats(ids)`.
- `quotaCost(operation)` pour la comptabilité des quotas.

Ajouter LinkedIn ou X plus tard = écrire un nouvel adaptateur. Le reste de l’app lit `capabilities` pour savoir quoi afficher.

### Multi-marques et sécurité

- Toutes les tables métier portent `brand_id`. Les politiques RLS filtrent par appartenance (`brand_members`), même avec un seul utilisateur : l’app est prête si un monteur ou un associé doit accéder à une seule marque.
- Jetons OAuth chiffrés en base, clé dans les variables d’environnement, jamais envoyés au navigateur.
- Aucun secret dans le code ni dans git.

### Tâches en arrière-plan

- Une table `jobs` (type, payload, statut, tentatives, run\_after, erreur). pg\_cron crée les jobs récurrents et appelle une route worker qui les traite par petits lots, pour rester sous les limites de durée de Vercel.
- Jobs prévus : synchronisation des contenus de la marque, captures de vues, collecte de la veille, enrichissement par Claude, calcul des scores, regroupement des sujets, rapports hebdomadaires, rafraîchissement des jetons.
- Un compteur de quota par plateforme et par jour (`api_usage`) suspend les jobs avant tout dépassement.

## Modèle de données

Une esquisse de schéma à transformer en migrations Supabase. Règles communes : clés `uuid`, `created_at` partout, `brand_id` sur toute donnée métier, RLS par `brand_members`, index HNSW sur les colonnes `vector`, `unique (platform, external_id)` sur les vidéos. `vector(N)` = dimension du modèle d’embeddings retenu.

```sql
-- Marques et accès
brands (id, name, niche_description, language default 'fr', niche_embedding vector(N),
        settings jsonb)            -- poids de la veille, seuils, k de pondération, demi-vie
brand_members (brand_id, user_id, role default 'owner')

-- Comptes connectés
platform_accounts (id, brand_id, platform check in ('youtube','instagram','tiktok'),
        external_id, handle, display_name, account_type,  -- creator / business
        auth_method,               -- google_oauth | facebook_login | tiktok_login_kit | tiktok_business
        status, connected_at)
oauth_tokens (platform_account_id, access_token_enc, refresh_token_enc, expires_at, scopes text[])

-- Veille : chaînes et comptes suivis
tracked_sources (id, brand_id, platform, external_id, handle, follower_count,
        size_class,                -- micro <10k | small 10k-100k | mid 100k-1M | large >1M
        origin,                    -- manual | discovered
        active, added_at)

-- Vidéos (de la marque et suivies)
videos (id, platform, external_id, source_type,      -- own | tracked
        platform_account_id null, tracked_source_id null,
        title, description, published_at, duration_s,
        format,                    -- long | short | live | reel | tiktok | carousel | post
        view_era,                  -- YouTube : pre_2026_08_24 | post_2026_08_24
        thumbnail_url, thumbnail_path, permalink, transcript null, raw jsonb, first_seen_at)
video_snapshots (video_id, captured_at, age_hours, views, engaged_views null,
        likes, comments, shares null, saves null)
own_video_metrics (video_id, period_start, period_end,
        impressions, impressions_ctr, engaged_views, watch_time_minutes,
        avg_view_duration_s, avg_view_pct,
        retention_curve jsonb,     -- 100 points (YouTube)
        relative_retention jsonb,
        reach, avg_watch_time_s, total_watch_time_s,
        skip_rate, full_watch_rate,  -- Instagram / TikTok
        likes, comments, shares, saves, reposts, subscribers_gained,
        traffic_sources jsonb, fetched_at)

-- Scores
baselines (id, source_key, platform, format, view_era,
        age_point,                 -- d1 | d3 | d7 | d30 | current_band
        median_views, p90_views, n_videos, computed_at)
outlier_scores (video_id, age_point, score, size_class, percentile_in_class,
        baseline_id, confidence,   -- high | low | approx
        computed_at)

-- Enrichissement
video_features (video_id, features jsonb, model, prompt_version, created_at)
embeddings (id, entity_type, entity_id,
        kind,                      -- title | topic | passage | thumbnail | niche
        vector vector(N), model, created_at)

-- Sujets
topic_clusters (id, brand_id, label, centroid vector(N), size, stats jsonb, updated_at)
video_topics (video_id, cluster_id, similarity)
topic_opportunities (id, brand_id, cluster_id, platform, score, components jsonb,
        evidence_video_ids uuid[], suggested_angle, status, computed_at)

-- Bibliothèque et identités
library_items (id, brand_id, platform null,
        type,                      -- script | hook | title | thumbnail | visual | topic | format | other
        title, content_text, file_path, source_url, tags text[], notes,
        is_winner default false, linked_video_id null)
identities (id, brand_id, kind,     -- writing | visual
        version, profile jsonb, stylometrics jsonb, source_item_ids uuid[],
        active, approved_at)

-- Contenu : l'objet central
content_items (id, brand_id, working_title,
        status,                    -- idea | scripting | packaging | visuals | ready | published | analyzed
        format, target_platforms text[], topic_opportunity_id null, brief jsonb, updated_at)
scripts (id, content_item_id, version, origin,       -- generated | edited | final
        text, sections jsonb, critique jsonb, model, prompt_version)
title_candidates (id, content_item_id, text, structure, predicted_score, confidence,
        rank, selected, ab_variant null)
thumbnail_concepts (id, content_item_id, brief jsonb, image_path null, selected, ab_variant null)
visual_plans (id, content_item_id, version, segments jsonb)
publications (id, content_item_id, platform_account_id, video_id, published_at,
        is_trial_reel default false)
edit_diffs (id, generated_script_id, final_script_id, diff_summary jsonb,
        applied_identity_version null)

-- Apprentissage
ab_tests (id, content_item_id, video_id, kind,        -- title | thumbnail | combo
        variants jsonb, result jsonb, winner,
        outcome,                   -- winner | preferred | same | inconclusive
        recorded_at)
learned_rules (id, brand_id, platform, format,
        scope,                     -- topic | title | thumbnail | hook | script | visual | cadence
        statement, metric, niche_effect, niche_n, own_effect, own_n, blended_effect,
        confidence, status,        -- hypothesis | confirmed | rejected
        evidence jsonb, updated_at)
experiments (id, brand_id, hypothesis, variable, variants jsonb, platform,
        start_at, end_at, result jsonb, conclusion, rule_id null)
reports (id, brand_id null, period_start, period_end, content_md, data jsonb)

-- Technique
jobs (id, type, payload jsonb, status, attempts, run_after, last_error, brand_id null)
api_usage (platform, day, units, calls)
llm_calls (id, module, model, prompt_key, prompt_version, input_tokens, output_tokens,
        cost_estimate, brand_id null)
```

## Connexions aux plateformes et données disponibles

L’app n’utilise que les API officielles. Ce qui suit a été vérifié en décembre 2026 ; chaque point marqué « à confirmer » doit être revérifié dans la documentation au moment de coder le connecteur.

### YouTube

- Connexion : OAuth Google, scopes `youtube.readonly` et `yt-analytics.readonly`, un compte connecté par chaîne.
- Données publiques (YouTube Data API v3) : `channels.list`, `playlistItems.list` (playlist des mises en ligne) et `videos.list` (statistiques, jusqu’à 50 vidéos par appel) coûtent 1 unité chacun. Le quota est de 10 000 unités par jour et par projet Google Cloud, partagé par toutes les marques. `search.list` a un quota séparé de 100 appels par jour : il est réservé à la découverte de nouvelles chaînes ([quotas officiels](https://developers.google.com/youtube/v3/determine_quota_cost)).
- Données de la chaîne (YouTube Analytics API) : `views`, `engagedViews`, `estimatedMinutesWatched`, `averageViewDuration`, `averageViewPercentage`, `videoThumbnailImpressions`, `videoThumbnailImpressionsClickRate`, courbe de rétention (`audienceWatchRatio` sur 100 points de `elapsedVideoTimeRatio`), `relativeRetentionPerformance`, `likes`, `shares`, `comments`, `subscribersGained`, sources de trafic ([métriques](https://developers.google.com/youtube/analytics/metrics)).
- Définition d’une vue : depuis le 24 août 2026, une vue publique compte dès la première image, sur tous les formats, y compris une lecture lancée au survol. L’ancienne définition s’appelle « vue engagée ». Les totaux existants ne sont pas recalculés ([annonce YouTube](https://blog.youtube/inside-youtube/engaged-views-youtube-explained/)). Les conséquences sont traitées dans le moteur d’analyse.
- A/B tests (Test & Compare) : jusqu’à 3 titres, miniatures ou combinaisons ; le gagnant est désigné au temps de visionnage, pas au taux de clic ([aide YouTube](https://support.google.com/youtube/answer/16391400)). Aucune API connue pour lire les résultats : saisie manuelle dans l’app.
- Transcriptions des vidéos d’autres chaînes : non disponibles par l’API YouTube. L’import par lien les obtient avec Gemini, qui accepte officiellement l’adresse d’une vidéo YouTube publique (fonction en préversion, 8 h de vidéo par jour en palier gratuit) ; sinon l’utilisateur les colle dans la bibliothèque.
- Shorts : l’API ne les signale pas explicitement. Détection par heuristique (durée de 3 min maximum et format vertical), à confirmer.

### Instagram

- Connexion : compte professionnel (Créateur ou Entreprise) rattaché à un portefeuille business Meta, via « Instagram API with Unified Login », recommandée par Meta et seule à recevoir les nouveautés ([doc](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-unified-login)). Page Facebook facultative. Elle est compatible avec Business Discovery ([doc](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/business-discovery)). Permissions : `instagram_basic`, `instagram_manage_insights`, choisies dans une configuration du tableau de bord Meta. À confirmer : Meta présente `instagram_manage_messages` comme obligatoire dans la configuration standard ; l’app ne lit aucun message.
- Données de la marque, par publication : `views`, `reach`, `likes`, `comments`, `saved`, `shares`, `reposts`, `ig_reels_avg_watch_time`, `ig_reels_video_view_total_time`, `reels_skip_rate` (part des vues abandonnées dans les 3 premières secondes ; métrique estimée, encore en développement chez Meta) ([doc](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights)).
- Données du compte : certaines métriques sont indisponibles sous 100 abonnés et les données de compte ne sont conservées que 90 jours, d’où des captures régulières.
- Autres comptes (Business Discovery) : par nom d’utilisateur, comptes professionnels uniquement. Nombre d’abonnés et de publications, puis pour chaque publication `comments_count`, `like_count` et `view_count` (Reels). Les comptes soumis à une limite d’âge ne renvoient rien.
- Trial Reels : montrés d’abord à des non-abonnés, partageables ensuite aux abonnés. Outil de test des accroches et des sujets ; l’app marque ces publications (`is_trial_reel`).
- Limites de débit : à mesurer pendant le développement.

### TikTok

- Connexion : compte Créateur ou Entreprise (les comptes personnels ne sont pas couverts par l’API for Business).
- Display API (Login Kit, scopes `user.info.basic` et `video.list`) : compteurs par vidéo, à savoir vues, likes, commentaires, partages ([objet vidéo](https://developers.tiktok.com/docs/en/tiktok-api-v2-video-object)).
- TikTok API for Business (Accounts API) : durée moyenne de visionnage, taux de visionnage complet, temps total, portée, sources d’impressions, pays de l’audience, avec 24 à 48 h de décalage. Vérifié via la documentation de plusieurs connecteurs tiers ; noms de champs à confirmer dans la documentation officielle.
- Autres comptes : l’API de recherche est réservée à la recherche non commerciale, les créateurs n’y ont pas droit ([conditions](https://developers.tiktok.com/products/research-api)). Les conditions de TikTok interdisent l’extraction automatisée sans accord écrit. Donc aucune donnée concurrente TikTok automatique : la veille TikTok repose sur la bibliothèque (ajouts manuels) et sur les sujets repérés sur Shorts et Reels.

### Démarches à lancer en semaine 1

- [ ] Google Cloud : créer le projet, activer YouTube Data API v3 et YouTube Analytics API, configurer l’écran de consentement OAuth. À confirmer : en mode « Testing », les jetons de rafraîchissement expirent au bout de 7 jours ; passer l’app en production (application non vérifiée acceptable pour un usage personnel).
- [ ] Meta for Developers : créer l’app, l’associer à un portefeuille business, créer la configuration « API setup with Unified login » avec les statistiques, rattacher chaque compte Instagram professionnel au portefeuille. À confirmer : le mode développement suffit pour des comptes dont l’utilisateur a un rôle dans l’app.
- [ ] TikTok for Developers : app avec Login Kit et Display API. TikTok API for Business : app pour l’Accounts API. Les validations peuvent prendre plusieurs jours.
- [ ] Clés API Anthropic et Voyage AI.

## Moteur d’analyse commun

Tous les outils reposent sur quatre couches : collecte, score de surperformance, enrichissement par Claude et comparaison au sein d’une même chaîne. Elles tournent en tâches de fond, pour chaque marque.

### 1. Collecte et captures

- Sources suivies : l’utilisateur ajoute 10 à 30 chaînes ou comptes de sa niche par marque. L’app peut proposer d’autres chaînes (via le petit quota de recherche) ; l’utilisateur valide.
- Chaque jour : détection des nouvelles vidéos (playlist des mises en ligne), puis lecture des vues, likes et commentaires par lots de 50.
- Calendrier des captures par vidéo : toutes les 6 h pendant les 72 premières heures, puis chaque jour jusqu’à J+30, puis chaque semaine jusqu’à J+90, puis arrêt. Les vidéos de la marque restent suivies chaque mois.
- Points d’âge figés : J+1, J+3, J+7, J+30, calculés par interpolation entre les deux captures qui les encadrent.
- Budget de quota indicatif : 10 marques × 30 chaînes = 300 chaînes et environ 9 000 vidéos actives, soit moins de 2 000 unités par jour sur 10 000. Le compteur `api_usage` reste la référence.
- Instagram : Business Discovery une fois par jour pour chaque compte suivi. TikTok : pas de collecte concurrente.
- Vidéos de la marque : métriques chaque jour ; courbe de rétention à J+7 et J+30.

### 2. Score de surperformance

Le score mesure combien de fois une vidéo dépasse la norme de sa propre chaîne, à âge égal :

```latex
S_{v,a} = \frac{\text{vues}_v(a)}{\operatorname{med}\{\text{vues}_u(a) : u \in B_v\}}
```

- `a` = l’âge de la vidéo. J+7 est la référence ; J+1 et J+3 servent à la vitesse, J+30 à la maturité.
- `B_v` = la base de comparaison : les 10 à 20 dernières vidéos de la même chaîne, même format, même époque de comptage, hors la vidéo elle-même. Moins de 5 vidéos : confiance « faible ».
- Toujours la médiane, jamais la moyenne : un ancien carton gonflerait la moyenne.
- Formats séparés : long, short, live, reel, tiktok.
- Époques YouTube : une vidéo publiée avant le 24 août 2026 appartient à l’époque A, après à l’époque B. Une base ne mélange jamais les époques. La veille ne retient que l’époque B ; l’époque A reste en archive avec la confiance « approx ». Pour les chaînes de la marque, l’app utilise les vues engagées, qui gardent l’ancienne définition sur toute la période.
- Vidéo découverte tard, sans captures jeunes : vues actuelles divisées par la médiane des vues actuelles des vidéos de la chaîne d’âge comparable (à 25 % près), confiance « approx ».
- Taille de chaîne : classes micro (moins de 10 000 abonnés), small (jusqu’à 100 000), mid (jusqu’à 1 million), large. Les petites chaînes produisent plus souvent des scores extrêmes, donc l’app calcule aussi le percentile du score dans sa classe et s’en sert pour les classements.
- Seuils d’affichage, à recalibrer sur le corpus réel après 1 000 vidéos : 2× à regarder, 5× fort, 10× exceptionnel. Repère publié : la chaîne médiane atteint 5× environ une vidéo sur 10 et 10× environ une sur 23 ([OverseerOS](https://www.overseeros.com/blog/how-often-youtube-videos-go-viral)).
- Vitesse : vues par heure sur les 48 premières heures, divisées par la médiane de la chaîne pour la même mesure. Elle repère les sujets qui partent fort.
- Engagement public : likes et commentaires rapportés aux vues, comparés à la médiane de la chaîne.

### 3. Enrichissement par Claude

Pour chaque vidéo, Claude (modèle Haiku) produit une fiche JSON (`video_features`) à partir du titre, de la description, de la miniature (vision) et de la transcription quand elle existe :

- Contenu : sujet, angle, promesse, public visé, format éditorial (tutoriel, liste, histoire, réaction, test, comparaison, actualité…), émotion dominante.
- Titre : structure (question, liste chiffrée, « comment », affirmation forte, contraste A contre B, défi, résultat), longueur, présence de chiffres, boucle de curiosité, contraste.
- Miniature : nombre et taille des visages, émotion, regard caméra, texte (présence, nombre de mots, contenu), contraste, couleurs dominantes, nombre de sujets, composition, complexité du fond, objets clés, relation au titre (complète ou répète).
- Accroche, si transcription : type et durée estimée.

Embeddings calculés pour le titre, le sujet (titre + résumé) et la miniature (via la description produite par Claude). Le prompt et le modèle sont versionnés ; un changement de schéma déclenche un ré-enrichissement.

### 4. Comparaison au sein d’une même chaîne

C’est l’idée centrale : comparer les cartons et les flops d’une même chaîne neutralise la taille, l’audience et la qualité de production. Ce qui reste, c’est l’effet du sujet et de la présentation.

1. Pour chaque chaîne suivie, séparer les vidéos fortes (score de 3× ou plus, ou 10 % supérieurs de la chaîne) et faibles (score de 0,7× ou moins), même format et même époque.
2. Pour chaque trait de la fiche, calculer le « lift » : fréquence chez les fortes divisée par la fréquence chez les faibles, chaîne par chaîne.
3. Faire la moyenne entre chaînes avec le même poids par chaîne, pour qu’une grosse chaîne prolifique ne domine pas.
4. Garder un trait s’il apparaît dans au moins 5 chaînes et 20 vidéos ; estimer l’incertitude par bootstrap sur les chaînes.
5. Enregistrer le résultat comme règle de niche au statut « hypothèse » (`learned_rules`).

### Fiche « ce que chaque plateforme récompense »

Texte fixe injecté dans les prompts (`platformKnowledge`), à réviser tous les 3 mois :

- YouTube : le système combine taux de clic, temps de visionnage et satisfaction mesurée par sondages et autres retours ; les poids ne sont pas publiés. Les A/B tests désignent le gagnant au temps de visionnage.
- Instagram : d’après Adam Mosseri, les trois signaux principaux sont le temps de visionnage, les likes par personne touchée et les envois en message par personne touchée. Les likes pèsent un peu plus auprès des abonnés, les envois auprès des non-abonnés.
- TikTok : officiellement, regarder une vidéo longue jusqu’au bout est un signal fort, plus que des signaux faibles comme le pays ; les interactions (likes, partages, commentaires, abonnements) comptent ; aucune pondération publiée.
- Métriques cibles : pour YouTube long, temps de visionnage par impression (taux de clic × durée moyenne), avec la rétention relative comme garde-fou. Pour Shorts, Reels et TikTok : tenue des 3 premières secondes, taux de complétion, partages et likes rapportés à la portée.

## Bibliothèque de références et identités

La bibliothèque est la matière première des outils ; les identités en sont le résumé structuré et validé par l’utilisateur.

### Bibliothèque

- Une bibliothèque par marque, classée par plateforme (YouTube, Instagram, TikTok ou toutes).
- Types : script, accroche, titre, miniature, visuel (image ou capture de plan), sujet, format, autre.
- Import d’une vidéo YouTube par lien : à partir de l’adresse seule, l’app récupère titre, description, tags, miniature, script, accroche, structure et style visuel, puis range chaque élément sous son type. L’analyse est partagée entre marques (jamais payée deux fois). Pas de capture d’image extraite de la vidéo : le style est décrit. Finesse d’observation selon la durée : jusqu’à 5 images par seconde en haute résolution pour les vidéos de 3 min maximum, 2 images par seconde jusqu’à environ 10 min, puis 1, et moins au-delà d’une demi-heure.
- Ajout : coller un texte, importer une image, coller un lien (l’app récupère titre, miniature et statistiques quand c’est une vidéo YouTube ou un compte suivi), ou bouton « Ajouter à la bibliothèque » depuis la veille.
- Champs : titre, contenu, fichier, lien source, tags, notes, plateforme, case « référence gagnante », vidéo liée.
- Indexation : chaque élément est découpé en passages (un script par section ou paragraphe, une accroche = un passage) puis vectorisé. Les images reçoivent une description par Claude, elle aussi vectorisée.
- Utilisation automatique : les outils récupèrent les passages les plus proches de la tâche, filtrés par type et plateforme. Les références gagnantes et les vidéos de la marque qui ont surperformé passent en priorité.
- Quand une vidéo de la marque dépasse 2× sa médiane, l’app propose de l’ajouter comme référence gagnante.
- Recherche plein texte et par similarité, avec filtres.

### Identité d’écriture

Construite à partir des références choisies par l’utilisateur (idéalement 5 à 20 scripts ou transcriptions, plus des accroches et des titres). Elle a deux parties :

1. Des mesures calculées par le code, pas par Claude : longueur des phrases (moyenne et distribution), part de questions et d’exclamations, tutoiement ou vouvoiement, mots fréquents hors mots vides, expressions récurrentes, longueur des scripts par format, débit en mots par minute quand la durée est connue.
2. Une fiche rédigée par Claude (Opus) : ton, persona, niveau de langage, humour, types d’accroches avec exemples, structures récurrentes, transitions, façon d’amener les appels à l’action, expressions signatures, mots et tournures interdits, règles de rythme, courts extraits représentatifs. Une sous-partie « titres » : structures préférées, longueur, mots interdits.

L’identité est versionnée. L’utilisateur la relit, la corrige et la valide avant activation ; une seule version active par marque. Les mises à jour proposées par le module Scripts (apprentissage par les corrections) ou par les règles apprises ne s’appliquent jamais sans validation.

### Identité visuelle

Construite par Claude (Sonnet, vision) à partir des références visuelles : images, captures de plans, miniatures.

- Palette (codes couleur), typographies et style du texte à l’écran.
- Cadrages préférés, style de miniature (visage ou non, émotion type, quantité de texte).
- Style de montage : rythme des changements de plan, types de plans, motion design, étalonnage.
- Éléments récurrents (logo, habillage) et choses à éviter.

Versionnée et validée comme l’identité d’écriture. Utilisée par les modules Miniatures et Visuels vidéo.

### Gabarits de formats

Un gabarit de structure par format, modifiable : YouTube long, Short, Reel, TikTok, carrousel. Un gabarit = une suite de blocs avec une durée cible et des règles. Le gabarit par défaut est la formule en 7 blocs de l’utilisateur, détaillée dans le module Scripts.

## Module Veille de sujets

Chaque semaine et à la demande, la veille classe les sujets de la niche de chaque marque par score d’opportunité et propose un angle pour chacun.

### Regroupement des sujets

- Entrée : l’embedding « sujet » des vidéos de la veille publiées dans les 90 derniers jours (époque B pour YouTube).
- Affectation : une vidéo rejoint le groupe le plus proche si la similarité cosinus dépasse un seuil (0,80 par défaut, réglable), sinon elle ouvre un nouveau groupe. Les groupes proches sont fusionnés chaque semaine.
- Claude donne un nom court à chaque groupe.
- Les références « sujet » de la bibliothèque et les vidéos de la marque sont rattachées aux mêmes groupes.

### Score d’opportunité

```latex
O = F^{w_F} \times R^{w_R} \times A^{w_A} \times (1 - Sat)^{w_S} \times N
```

Chaque composante est ramenée entre 0 et 1 :

- F, la force : somme de log2(score) des vidéos du groupe à 2× ou plus, pondérée par leur percentile dans leur classe de taille, avec un bonus pour le nombre de chaînes distinctes (un sujet qui marche sur 4 chaînes vaut plus qu’un sujet qui marche 4 fois sur une seule). Normalisée par rang parmi les groupes de la marque.
- R, la fraîcheur : décroissance exponentielle selon l’âge des vidéos fortes (demi-vie de 30 jours par défaut), plus un bonus quand des vidéos de moins de 7 jours ont une vitesse sur 48 h de 2× ou plus.
- A, l’adéquation : similarité entre le centre du groupe et l’empreinte de la niche (description de niche, identité, bibliothèque). Dès 10 vidéos publiées, elle se mélange avec la similarité aux vidéos de la marque qui ont surperformé, avec un poids qui grandit selon la règle de la section Boucle d’apprentissage.
- Sat, la saturation : part des vidéos du groupe publiées dans les 30 derniers jours dont le score est inférieur à 1.
- N, la nouveauté : 1 par défaut ; 0,3 si la marque a déjà publié sur ce sujet dans les 90 derniers jours (similarité de 0,85 ou plus avec un de ses contenus).
- Poids par défaut : w\_F = 1, w\_R = 0,7, w\_A = 1, w\_S = 0,5. Tous réglables par marque (`brands.settings`).

### Ce que l’utilisateur voit

- Les 10 meilleurs sujets par marque et par plateforme. Pour chacun : nom, score et ses composantes, 3 à 5 vidéos preuves (miniature, titre, score, chaîne), traits communs (structures de titre, traits de miniature), formats suggérés.
- Un angle proposé par Claude dans l’identité de la marque : angle, promesse, pourquoi maintenant.
- Actions : « Créer un contenu » (un Contenu au statut idée, pré-rempli), « Ajouter à la bibliothèque », « Ignorer » (sujet masqué, décision enregistrée).
- Alerte : une vidéo d’une chaîne suivie dépasse 5× dans ses 72 premières heures.
- Instagram : les Reels des comptes suivis sont traités comme des vidéos au format « reel ».
- TikTok : pas de données concurrentes. L’écran l’indique et s’appuie sur les sujets Shorts et Reels et sur les références ajoutées à la main.

## Module Scripts

Le module écrit un script à partir d’un sujet, dans l’identité d’écriture de la marque, en suivant par défaut la formule en 7 blocs de l’utilisateur. L’identité décide de la voix, la formule décide de la structure.

### Pourquoi cette approche

Donner des exemples à imiter rend le style jusqu’à 23,5 fois plus fidèle qu’une simple consigne, et la façon de rédiger le prompt compte plus que la taille du modèle ([étude](https://arxiv.org/abs/2509.24930v1), menée sur des modèles open source). Le fine-tuning va plus loin : des experts qui préféraient le texte humain à 82,7 % face à une IA guidée par prompt ont choisi l’IA à 62 % une fois celle-ci entraînée sur l’auteur ([étude](https://arxiv.org/html/2601.18353v1), sur des extraits littéraires). Mais un modèle entraîné par marque serait lourd à maintenir pour 10 marques ; il n’est pas prévu en v1. D’où la méthode retenue : une fiche d’identité explicite, les exemples les plus proches de la tâche, une relecture critique et l’apprentissage par les corrections.

### Entrées

- Sujet et angle (souvent issus de la veille), format (court de 30 à 60 s ou long de 5 à 20 min ; court par défaut), plateformes visées.
- Avatar : qui regarde, son niveau (débutant, intermédiaire, expert), sa douleur principale.
- Preuves disponibles (chiffres, résultats clients, démonstration), appel à l’action ou ressource, titre s’il existe, faits et sources fournis par l’utilisateur.
- S’il manque des éléments : une seule série de questions courtes. Sans réponse, des hypothèses raisonnables affichées en tête.
- Règle absolue : ne jamais inventer de preuve ni de fait. Sans donnée réelle, le script écrit un emplacement entre crochets, par exemple `[X clients]`, ou utilise la « transformation désirée ».

### Principe de la formule

- Un script fonctionne quand, à chaque instant, ce que le spectateur reçoit dépasse ce qu’il attendait. Trois moments décident de cet écart : les premières secondes (elles confirment la promesse du titre, puis la dépassent), le premier point du corps (il ne doit pas sonner comme du déjà-vu) et la fin (un récap qui rappelle tout ce que le spectateur a gagné).
- La curiosité naît du contraste : avant contre après, croyance commune contre alternative.
- Chaque script fait gravir l’échelle de dopamine : stimulation (visuel de 0 à 2 s), captivation (une question s’ouvre), anticipation (le spectateur devine), validation (réponse non évidente), affection (il apprécie le messager), révélation (il associe la marque à une valeur régulière).

### La formule en 7 blocs

| Bloc | Rôle | Règles |
| --- | --- | --- |
| 0. Préparation | Avant d’écrire | Avatar et douleur en une phrase, niveau de vocabulaire. Titre et attente exacte qu’il crée. 3 à 6 points uniques (1 en format court), sans déjà-vu ; si rien n’est neuf, le dire et proposer un angle plus original. Ordre : 2e meilleur point, meilleur point, puis le reste. Deux « aha » placés tôt. Emplacement du CTA. Nom de la méthode si le contenu s’y prête (« boîte magique »). |
| 1. Accroche | 0 à 3 s | Un visuel qui tranche avec le fil. Quelques mots à l’écran. Une première phrase qui confirme le titre, fait une promesse forte liée au résultat voulu, interpelle l’avatar et ouvre une question grande et pertinente. |
| 2. Lock-in zone | Phrases 2 à 4 | 1 à 3 phrases qui font monter la curiosité, méthode choisie selon le risque de l’accroche (tableau suivant). |
| 3. Pont d’intro | Surtout en format long | Croyance commune puis contre-pied, crédibilité en une phrase, plan annoncé. En format court : fondu dans la lock-in zone ou supprimé. |
| 4. Corps | Les points | Pour chaque point : contexte, enjeux, application, exemple, principe, relance vers le point suivant. Donner des faits qui laissent deviner, puis surprendre. Fermer toutes les boucles ouvertes. |
| 5. CTA intégré | Après le 2e « aha » | Poser la douleur que le point vient de soulever, présenter la ressource comme la suite logique, reprendre sans rupture. |
| 6. Outro | Fin | Résumer chaque point en une phrase, rappeler la douleur résolue, finir sur une note haute. Un dernier CTA aligné peut suivre. |

Méthodes de lock-in zone :

| Risque de l’accroche | Méthode |
| --- | --- |
| Promesse forte mais douteuse, preuve chiffrée disponible | Teaser de preuve |
| Promesse forte mais douteuse, sans chiffre | Transformation désirée |
| Prémisse un peu fade | Contraste rapide : croyance commune, puis l’alternative |
| Objection évidente qui fera partir | Traitement d’objection immédiat |
| Promesse floue ou concept nouveau | Double affirmation : redire la promesse autrement |

La « boîte magique » (nommer la méthode, expliquée plus tard) se combine avec toutes les autres.

Format court : douleur et émotion, échec des méthodes classiques, nouveau mécanisme nommé, résultats réels (ou emplacement de preuve), CTA. On garde accroche, lock-in zone, un point et CTA, soit 110 à 160 mots pour 60 secondes.

Style : phrases courtes, langage parlé, comme à une seule personne. Chaque phrase donne envie d’entendre la suivante. Vocabulaire au niveau de l’avatar. Aucun jargon de formule dans le texte parlé (ne jamais dire « lock-in zone » au spectateur).

### Pipeline de génération

1. Contexte : identité d’écriture active, gabarit du format, 3 à 5 passages de référence les plus proches pour chaque bloc (des accroches pour écrire l’accroche, etc.), règles apprises pour ce format et cette plateforme, fiche plateforme.
2. Préparation (bloc 0) par Opus, montrée à l’utilisateur, qui peut l’ajuster avant la rédaction.
3. Rédaction bloc par bloc par Opus. Si le titre et la miniature sont déjà choisis, le script tient leur promesse.
4. Relecture critique par Sonnet : checklist ci-dessous, identité et règles de la plateforme. Sortie JSON : note par critère et corrections précises.
5. Réécriture des passages signalés par Opus.
6. Contrôles par le code : écart aux mesures de l’identité (longueur des phrases, mots interdits, tutoiement), durée estimée (environ 150 mots par minute, ou le débit de l’identité), crochets restants.
7. Livrable : hypothèses, préparation, tableau Bloc / Texte parlé / Visuel et texte à l’écran / Technique, texte parlé seul pour le prompteur, durée et nombre de mots, 3 variantes d’accroche et de lock-in zone avec des méthodes différentes, liste des emplacements à compléter.
8. Actions : modifier en ligne, régénérer un bloc, raccourcir, adapter au format long ou court, adapter à une autre plateforme, valider la version finale.

### Checklist de relecture

- La première phrase confirme le titre en moins de 3 secondes.
- Une question grande et pertinente s’ouvre dès l’accroche.
- La lock-in zone utilise la méthode adaptée au risque.
- Le contraste A contre B est posé dès l’intro.
- Toute preuve est réelle ou marquée entre crochets.
- Chaque point apporte du nouveau ; l’ordre est 2e meilleur, meilleur, puis le reste.
- Deux « aha » arrivent tôt (format long).
- Chaque point suit contexte, enjeux, application, exemple, principe, avec une relance.
- Le CTA résout un problème du point qu’il suit.
- L’outro résume et finit haut.
- Lu à voix haute, le script coule et respecte la durée visée.
- Le texte respecte l’identité d’écriture et les règles apprises.

Erreurs à éviter : écrire l’intro avant d’avoir des points uniques, ouvrir sur une stratégie sans contexte ni enjeux, mettre le meilleur point en premier puis baisser, promesse sans preuve, douleur trop vague, boucle ouverte jamais fermée, CTA qui coupe le récit.

### Apprentissage par les corrections

- L’app garde la version générée et la version finale, calcule l’écart et demande à Claude de le résumer en règles de style (par exemple : « raccourcit toutes les phrases de plus de 20 mots »).
- Après 3 scripts corrigés, elle propose une nouvelle version de l’identité que l’utilisateur valide ou refuse.

### Apprentissage par la rétention

- YouTube : la courbe de rétention (100 points) est alignée sur les blocs du script. La position de chaque bloc est estimée par le cumul des mots, ou donnée par les chapitres si l’utilisateur les a marqués.
- L’app repère les chutes (pente plus forte que la médiane de la vidéo, seuil réglable), les remontées (revisionnages) et le décrochage initial (rétention à 30 s en format long, 3 s en format court).
- Chaque événement est rattaché à son bloc et à sa technique (type d’accroche, méthode de lock-in) pour alimenter les règles apprises, avec l’effet mesuré et le nombre de vidéos.
- Instagram : taux d’abandon à 3 s et durée moyenne rapportée à la durée de la vidéo. TikTok : taux de visionnage complet et durée moyenne. Les deux servent à évaluer l’accroche et la tenue.

## Module Titres

Le module génère des titres dans l’identité de la marque, écarte les faibles et envoie les 3 meilleurs en A/B test. C’est le test qui désigne le gagnant, pas le modèle.

### Pourquoi le test décide

Dans la version révisée d’une étude sur 17 681 tests A/B de titres, choisir le meilleur titre parmi plusieurs donne environ 33 % de réussite au hasard, 40 % avec GPT-4 guidé par prompt et 46 à 47 % avec un modèle à embeddings ou fine-tuné ([LOLA, v3](https://arxiv.org/abs/2406.02611)). Une prépublication trouve qu’une régression sur embeddings classe mieux les titres qu’un LLM fine-tuné, avec environ 7 points d’avance ([arXiv 2608.11912](https://arxiv.org/pdf/2608.11912)). Le modèle sert donc à éliminer et à prioriser ; l’A/B test tranche.

### Pipeline

1. Contexte : sujet, angle, promesse, script s’il existe, partie « titres » de l’identité, les 20 titres de la niche les plus proches du sujet parmi les vidéos à 3× ou plus (avec leur structure), règles apprises sur les titres, plateforme et format.
2. Génération par Sonnet : 25 titres couvrant au moins 6 structures différentes (question, liste chiffrée, « comment », affirmation forte, contraste A contre B, résultat, défi). 100 caractères maximum pour YouTube, aucun mot interdit par l’identité.
3. Filtres automatiques : doublons (similarité de 0,92 ou plus), longueur, mots interdits. Claude vérifie que le script tient la promesse du titre, sinon le titre est rejeté : YouTube juge au temps de visionnage, le piège à clics se paie.
4. Score prédit, avec une confiance toujours affichée (faible, moyenne, élevée) :
   - Sans données de niche : Claude classe selon la clarté, la curiosité et l’identité. Confiance faible.
   - Dès environ 200 titres de niche avec un score : plus proches voisins. Le score prédit est la moyenne, pondérée par la similarité, du log du score des 25 titres de niche les plus proches (même format, époque B).
   - Dès environ 1 000 titres : régression ridge sur les embeddings vers le log du score. Elle est évaluée sur des données mises de côté, par la précision à classer deux titres d’une même chaîne, et ne remplace les plus proches voisins que si elle fait mieux.
5. Sélection : les 3 meilleurs titres de structures différentes (similarité inférieure à 0,85 entre eux), choisis avec la miniature pour qu’ils se complètent sans se répéter.
6. A/B test YouTube (Test & Compare) : jusqu’à 3 titres ou combinaisons titre et miniature, lancé depuis YouTube Studio. Des variantes trop proches allongent le test sans désigner de gagnant, d’où la diversité. L’utilisateur saisit le résultat dans l’app : gagnant, préféré, identique ou non concluant, avec les parts de temps de visionnage.
7. Apprentissage : les résultats alimentent `ab_tests` puis les règles apprises (structures qui gagnent pour cette marque). Le titre final et le score de la vidéo enrichissent les données d’entraînement.

### Shorts, Reels et TikTok

Pas d’A/B test de titre sur ces formats : le « titre » est le texte à l’écran de l’accroche et la légende. Le module propose 5 variantes de texte d’accroche. Les tests passent par les Trial Reels sur Instagram, ou par des expériences (variantes publiées à des dates différentes).

## Module Miniatures

Le module propose 3 concepts de miniature fondés sur ce qui marche dans la niche de la marque, dans son identité visuelle, et pensés avec le titre.

### Pas de règle universelle

- Sur 300 000 vidéos virales, les miniatures avec visage ne font pas mieux en moyenne que celles sans visage ; l’effet varie selon la niche ([Search Engine Journal](https://www.searchenginejournal.com/do-faces-help-youtube-thumbnails-heres-what-the-data-says/563944/)).
- Sur 500 miniatures de vidéos qui ont cartonné, 72 % portaient du texte. « Aucun texte » était pourtant la tranche la plus fréquente (28 %) parmi celles classées par nombre de mots. L’étude mesure ce qui est présent, pas ce qui cause le succès ([vidIQ](https://vidiq.com/research/youtube-thumbnail-study/)).
- L’app calcule donc les traits gagnants niche par niche, par la comparaison au sein d’une même chaîne (section Moteur d’analyse).

### Analyse

- Les traits de miniature sont extraits pour chaque vidéo de la veille et de la marque.
- Tableau de la niche, mis à jour chaque semaine : pour chaque trait, le lift entre vidéos fortes et faibles, le nombre de chaînes concernées et la confiance.
- Galerie des miniatures des vidéos à 5× ou plus de la niche, filtrable par trait.

### Génération des concepts

Entrées : titres retenus, promesse, résumé du script, identité visuelle, traits gagnants de la niche avec leur confiance, miniatures de référence de la bibliothèque, règles apprises sur les miniatures, miniatures récentes de la marque (pour éviter de se répéter).

Sortie de Sonnet : 3 concepts différents, chacun avec :

- L’idée en une phrase et pourquoi elle devrait marcher (traits de niche invoqués).
- La composition : sujet, position, taille du visage, arrière-plan, décrite pour la personne qui réalise la miniature.
- L’émotion et le regard.
- Le texte exact (de 0 à quelques mots, selon la niche) et la typographie de l’identité.
- Les couleurs : palette de l’identité et contraste.
- La relation au titre : le texte de la miniature complète le titre, il ne le répète pas.
- Le plan à tourner si une photo est nécessaire.
- Un croquis de mise en page en SVG simple (formes et texte) généré par l’app. La génération d’images réalistes est un module futur.

Contrôles : cohérence avec l’identité visuelle et promesse tenue par le script.

### Test et apprentissage

- Les concepts réalisés partent dans l’A/B test YouTube, seuls ou combinés aux titres.
- Les résultats alimentent les règles apprises de la marque. Les traits de la miniature finale et le score de la vidéo enrichissent l’analyse de la niche.

## Module Visuels vidéo

Le module transforme un script validé en plan de tournage et de montage : un type de visuel par séquence, adapté au format et à l’identité visuelle.

### Entrées

Script final découpé en blocs, format et plateforme, identité visuelle active, références visuelles de la bibliothèque filtrées par format, règles apprises sur les visuels, et moyens disponibles déclarés pour la marque (face caméra possible ou non, banque d’images, motion design, captures d’écran).

### Découpage

- Le script est découpé en séquences, une idée ou une phrase forte par séquence. La durée est estimée avec le débit de l’identité.
- Pour chaque séquence, Sonnet produit une fiche JSON :
  - Type de plan : face caméra, plan d’illustration, motion design ou graphique, capture d’écran, archive ou banque d’images, texte plein écran.
  - Description de ce qu’on voit, cadrage et mouvement de caméra.
  - Texte exact à l’écran.
  - Transition, musique et effets sonores.
  - Durée.
  - Référence la plus proche dans la bibliothèque.
- Rythme : la fréquence cible des changements de visuel vient de l’identité visuelle et du format. L’accroche impose un visuel qui tranche dans les 2 premières secondes.
- Contrôles par le code : aucun visuel tenu au-delà de la durée maximale fixée par l’identité ; seuls les moyens disponibles sont utilisés.

### Livrables

- Tableau séquence, texte parlé, visuel, texte à l’écran, son, durée, exportable en CSV et en PDF.
- Liste des plans à tourner, regroupés par lieu ou par décor.
- Liste des visuels à trouver ou à créer : illustrations, captures, motion design.

### Apprentissage

- Après publication, les chutes de la courbe de rétention sont rapprochées des séquences. Un type de visuel tenu trop longtemps avant une chute devient une hypothèse, par exemple « changer de visuel avant 8 s sur ce format ».
- Une fois confirmées, ces règles ajustent le rythme cible de l’identité visuelle, après validation de l’utilisateur.

## Module Dashboard et stratégie

Deux niveaux : une vue globale de toutes les marques, puis une vue détaillée par marque, avec analyses, conseils et un bilan hebdomadaire rédigé par Claude. Graphiques avec Recharts.

### Vue globale

- Une carte par marque : vues engagées, temps de visionnage et abonnés gagnés sur 28 jours, comparés aux 28 jours précédents, par plateforme. Meilleure vidéo de la période.
- Alertes : vidéo de la marque à 2× ou plus de sa médiane (carton) ou à 0,5× ou moins (sous-performance) à J+3 et J+7 ; jeton de connexion expiré ; quota proche de la limite ; nouvelle opportunité forte dans la veille.

### Vue par marque

- Indicateurs par plateforme sur la période choisie.
- Tableau des contenus publiés avec leur score par rapport à la médiane de la marque (même formule que la veille, vues engagées pour YouTube) et la métrique cible du format :
  - YouTube long : impressions, taux de clic, durée moyenne, temps de visionnage par impression (taux de clic × durée moyenne), rétention relative.
  - Shorts, Reels, TikTok : tenue des 3 premières secondes (Instagram : 1 − taux d’abandon), taux de complétion (TikTok : taux de visionnage complet ; Instagram : durée moyenne rapportée à la durée), partages et likes rapportés à la portée.
- Performance par sujet, format, structure de titre, type d’accroche, jour et heure de publication.
- Courbe de rétention de chaque vidéo YouTube, avec les blocs du script superposés.
- Sources de trafic.

### Conseils et stratégie

- Bilan hebdomadaire par marque (Sonnet ; Opus pour le bilan mensuel) : ce qui a marché et pourquoi (hypothèses appuyées sur les chiffres), ce qui n’a pas marché, une ou deux expériences qui ne changent qu’un élément à la fois, sujets recommandés par la veille, conseils de rythme de publication et de répartition des formats.
- Déclinaison entre plateformes : proposer d’adapter une vidéo longue qui a marché en Short, Reel ou TikTok (et l’inverse), avec une accroche adaptée.
- Chaque conseil cite ses preuves (vidéos, chiffres, règles) et sa confiance.
- Aucun chiffre inventé : le prompt reçoit les données agrégées, et le code vérifie que chaque nombre cité dans le bilan existe dans ces données.
- Les bilans sont archivés et consultables.

## Boucle d’apprentissage et expériences

Chaque enseignement est enregistré comme une règle avec ses preuves. Au départ, la règle vient de la niche ; ensuite, les résultats de la marque prennent le dessus à mesure que ses vidéos s’accumulent.

### Règles apprises

- Exemple : « accroche en question, YouTube long : +12 % de rétention à 30 s, sur 8 vidéos ».
- Champs : portée (sujet, titre, miniature, accroche, script, visuel, rythme de publication), plateforme, format, énoncé, métrique, effet dans la niche et nombre d’observations, effet pour la marque et nombre de vidéos, effet combiné, confiance, statut, preuves (liens vers les vidéos et les tests).
- Sources : comparaison au sein des chaînes de la niche, performances des vidéos de la marque, courbes de rétention, A/B tests, Trial Reels, expériences.

### Pondération entre la niche et la marque

```latex
E = \frac{n_{marque} \cdot E_{marque} + k \cdot E_{niche}}{n_{marque} + k}
```

Par défaut k = 15, réglable par marque : après une quinzaine de vidéos sur un format, les données de la marque pèsent autant que la niche, puis davantage. Les effets sont exprimés en logarithme de ratio (log du lift, log de la variation de rétention) pour pouvoir être moyennés.

### Statuts

- Hypothèse : issue de corrélations, dans la niche ou dans la marque. Jamais présentée comme une certitude.
- Confirmée : validée par un A/B test avec un gagnant net, par une expérience concluante, ou par un effet cohérent sur au moins 10 vidéos de la marque.
- Rejetée : contredite par un test. Une règle rejetée n’est plus transmise aux outils.
- Revue mensuelle : Claude propose des changements de statut, l’utilisateur valide.

### Expériences

- Une expérience = une hypothèse, une seule variable, des variantes, une plateforme, une période et un critère de succès fixé à l’avance.
- Moyens de test : A/B test YouTube (titres et miniatures), Trial Reels sur Instagram (accroches et sujets auprès de non-abonnés), alternance planifiée de variantes sur TikTok et Shorts.
- Le résultat est mesuré ou saisi, la conclusion rédigée, et la règle liée mise à jour.

### Transmission aux outils

- Chaque outil reçoit les règles filtrées par portée, plateforme et format, triées par confiance, 10 au maximum par prompt, avec leur statut.
- Consigne dans les prompts : appliquer les règles confirmées, traiter les hypothèses comme des pistes, et signaler toute proposition qui s’en écarte volontairement.

## Prompts des outils

Chaque prompt est un fichier versionné (`prompts/<clé>.v<N>.md`), appelé par une fonction unique `runPrompt(clé, entrées)` qui valide la sortie et journalise l'appel dans `llm_calls`.

### Règles communes

- Contexte de la marque passé dans des balises : `<marque>`, `<identite>`, `<regles>`, `<references>`, `<plateforme>`, `<donnees>`.
- Sortie en JSON, validée par un schéma zod ; une seule nouvelle tentative si le JSON est invalide, puis erreur visible.
- Ne jamais inventer de fait, de chiffre ni de preuve : utiliser un emplacement entre crochets.
- Langue de rédaction = langue de la marque (français par défaut).
- Contexte stable (identité, fiche plateforme) placé en tête pour profiter de la mise en cache des prompts.
- Règles apprises transmises avec leur statut (confirmée ou hypothèse).

### Catalogue

| Clé | Modèle | Entrées | Sortie |
| --- | --- | --- | --- |
| `video.features` | Haiku (vision) | Titre, description, image de la miniature, transcription éventuelle | Fiche vidéo (contenu, titre, miniature, accroche) |
| `identity.writing` | Opus | Textes de référence, mesures calculées par le code | Fiche d'identité d'écriture, avec sa partie titres |
| `identity.visual` | Sonnet (vision) | Images de référence | Fiche d'identité visuelle |
| `topics.label` | Haiku | Titres et fiches d'un groupe | Nom court du sujet |
| `topics.angle` | Sonnet | Vidéos preuves, traits communs, identité | Angle, promesse, pourquoi maintenant, formats |
| `script.prepare` | Opus | Brief, identité, gabarit, règles | Bloc 0 : avatar, titre et attente, points ordonnés, « aha », place du CTA, méthode de lock-in |
| `script.write` | Opus | Préparation validée, références par bloc, titre et miniature retenus | Blocs : texte parlé, visuel et texte à l'écran, technique ; 3 variantes d'accroche |
| `script.critique` | Sonnet | Script, checklist, identité, fiche plateforme | Note et correction par critère |
| `script.rewrite` | Opus | Script, critique | Script corrigé |
| `script.editdiff` | Sonnet | Version générée, version finale | Règles de style déduites |
| `titles.generate` | Sonnet | Sujet, angle, script, identité titres, titres gagnants de niche, règles | 25 titres avec leur structure |
| `titles.promise` | Haiku | Titre, résumé du script | Promesse tenue ou non, raison |
| `titles.rank` | Sonnet | Titres, identité (sans données de niche) | Classement qualitatif, confiance faible |
| `hooks.variants` | Sonnet | Script court, identité, règles | 5 textes d'accroche à l'écran |
| `thumbnails.concepts` | Sonnet | Titres, script, identité visuelle, traits de niche, références | 3 concepts détaillés |
| `visuals.plan` | Sonnet | Script final, format, identité visuelle, moyens disponibles | Séquences avec plan, texte, son, durée |
| `report.weekly` | Sonnet | Données agrégées de la marque, règles, veille | Bilan, expériences proposées, sujets |
| `report.monthly` | Opus | Données du mois, bilans hebdomadaires | Bilan stratégique |
| `rules.review` | Sonnet | Règles, tests et expériences récents | Changements de statut proposés |

### Exemple de gabarit : `script.write`

```markdown
Tu es le scripteur de la marque {{brand.name}}. Tu écris en {{brand.language}}, dans la voix décrite par <identite>.
L'identité décide de la voix ; le gabarit décide de la structure.

<identite>{{writingIdentity}}</identite>
<plateforme>{{platformKnowledge}}</plateforme>
<gabarit>{{formatTemplate}}</gabarit>
<regles>{{learnedRules}}</regles>
<preparation>{{validatedPrep}}</preparation>
<references>{{referencesByBlock}}</references>
<emballage>Titre : {{title}} — Miniature : {{thumbnailBrief}}</emballage>

Consignes :
- Suis les blocs du gabarit dans l'ordre. La première phrase confirme le titre en moins de 3 secondes.
- N'invente aucune preuve ni aucun chiffre : écris un emplacement entre crochets.
- Phrases courtes, langage parlé, une seule personne en face. Jamais de jargon de formule à l'oral.
- Applique les règles confirmées ; traite les hypothèses comme des pistes.
- Inspire-toi du rythme des références sans copier leurs phrases.

Réponds uniquement en JSON :
{"blocks":[{"id":"hook","spoken":"","visual":"","onScreen":"","technique":""}],
 "hookVariants":[{"hook":"","lockIn":"","method":""}],
 "placeholders":[""]}
```

### Exemple de schéma : `video.features`

```json
{
  "topic": "", "angle": "", "promise": "", "audience": "",
  "editorialFormat": "tutorial|list|story|reaction|test|comparison|news|other",
  "emotion": "",
  "title": {"structure": "", "length": 0, "hasNumber": false, "curiosityLoop": false, "contrast": false},
  "thumbnail": {"faces": 0, "faceSize": "none|small|medium|large", "emotion": "", "eyeContact": false,
                "text": {"present": false, "words": 0, "content": ""}, "contrast": "low|medium|high",
                "dominantColors": [], "subjects": 0, "composition": "", "background": "simple|busy",
                "keyObjects": [], "titleRelation": "complements|repeats|unrelated",
                "description": ""},
  "hook": {"type": "", "estimatedSeconds": null}
}
```

## Écrans de l’application

Une barre latérale avec le sélecteur de marque en haut ; le menu est construit à partir des modules inscrits au registre. L’interface doit rester utilisable sur mobile pour consulter, valider et saisir les résultats des A/B tests ; la création se fait surtout sur ordinateur.

| Écran | Contenu | Actions principales |
| --- | --- | --- |
| Connexion | Formulaire Supabase Auth | Se connecter |
| Vue globale | Une carte par marque, alertes | Ouvrir une marque, traiter une alerte |
| Dashboard de la marque | Indicateurs par plateforme, contenus publiés et scores, rétention, performance par sujet et format, dernier bilan | Filtrer la période, ouvrir un contenu, lancer un bilan |
| Veille | Sujets classés, composantes du score, vidéos preuves, angle proposé, galerie des vidéos fortes | Créer un contenu, ajouter à la bibliothèque, ignorer |
| Studio | Contenus en colonnes par statut : idée, script, emballage, visuels, prêt, publié, analysé | Créer, déplacer, ouvrir |
| Fiche Contenu | Onglets Brief, Script, Titres, Miniatures, Visuels, Publication, Résultats | Générer, modifier, valider, lier la vidéo publiée, saisir un A/B test |
| Bibliothèque | Références par type et plateforme, recherche | Ajouter, étiqueter, marquer comme gagnante |
| Identités | Identité d’écriture, identité visuelle, gabarits de formats, versions | Générer, modifier, valider une version |
| Apprentissage | Règles apprises, A/B tests, expériences | Créer une expérience, changer un statut |
| Rapports | Bilans hebdomadaires et mensuels archivés | Lire, exporter |
| Réglages de la marque | Comptes connectés, sources suivies, niche, poids de la veille, k, moyens disponibles | Connecter, ajouter une source, régler |
| Réglages globaux | Quotas, coûts Claude, tâches de fond et erreurs, modèles utilisés | Relancer une tâche, changer un modèle |

## Plan de construction sur 8 semaines

Six étapes, chacune livrée en tranche verticale utilisable (base de données, logique, écran), dans un ordre dicté par les dépendances : les données d’abord, puis les outils qui s’en nourrissent.

```mermaid
flowchart LR
  S12["S1–S2 : Socle"] --> S34["S3–S4 : Scripts et titres"] --> S5["S5 : Veille"] --> S6["S6 : Dashboard"] --> S7["S7 : Miniatures et visuels"] --> S8["S8 : Boucle de retour"]
```

Le socle conditionne tout le reste ; les critères d’acceptation de chaque étape suivent.

### Semaines 1 et 2 : le socle

- Projet Next.js et Supabase, schéma, RLS, authentification, marques et sélecteur, registre de modules.
- Connecteurs YouTube (OAuth, Data API, Analytics API), Instagram (Facebook Login, insights, Business Discovery), TikTok (Display API ; API for Business dès validation).
- Table `jobs`, worker, compteur de quotas, captures de vues.
- Bibliothèque : ajout, découpage, embeddings, recherche.

Critères d’acceptation :

- [ ] Deux marques créées, chacune avec ses comptes, sans aucune donnée partagée.
- [ ] Une chaîne YouTube et un compte Instagram connectés : vidéos et métriques visibles.
- [ ] 20 chaînes suivies ajoutées : leurs vidéos sont collectées et capturées selon le calendrier.
- [ ] Une référence ajoutée se retrouve par recherche par similarité.
- [ ] Le quota consommé du jour est visible dans les réglages.

### Semaines 3 et 4 : identité, scripts, titres

- Identité d’écriture (mesures, fiche, validation, versions) et gabarits de formats, dont la formule en 7 blocs.
- Objet Contenu et écran Studio.
- Pipeline Scripts complet, apprentissage par les corrections.
- Module Titres : génération, filtres, vérification de la promesse, classement qualitatif.

Critères d’acceptation :

- [ ] Une identité générée à partir de 5 scripts, modifiée puis validée.
- [ ] Un script court et un script long contiennent tous les éléments du livrable, sans aucun chiffre inventé.
- [ ] 25 titres générés, 3 retenus avec leur confiance affichée.
- [ ] Un script corrigé produit des règles de style enregistrées.

### Semaine 5 : veille

- Enrichissement par Claude, scores de surperformance (âges, époques, tailles de chaîne), comparaison au sein des chaînes.
- Regroupement des sujets, score d’opportunité, écran Veille, alertes. Le classement des titres passe aux plus proches voisins dès que les données le permettent.

Critères d’acceptation :

- [ ] Les 10 meilleurs sujets s’affichent avec leurs composantes et leurs vidéos preuves.
- [ ] 10 scores recalculés à la main correspondent à ceux de l’app.
- [ ] Aucune base de comparaison ne mélange les époques de comptage YouTube.

### Semaine 6 : dashboard et stratégie

- Vue globale, dashboard de la marque, courbe de rétention avec les blocs du script.
- Bilan hebdomadaire avec vérification automatique des chiffres.

Critères d’acceptation :

- [ ] Les chiffres correspondent à YouTube Studio et à Instagram, aux délais de mise à jour près.
- [ ] Un bilan est généré sans aucun chiffre absent des données.

### Semaine 7 : miniatures et visuels

- Identité visuelle, tableau des traits de la niche, concepts de miniature avec croquis.
- Plan visuel par séquence, exports CSV et PDF.

Critères d’acceptation :

- [ ] Trois concepts de miniature conformes à l’identité visuelle, avec texte et couleurs précis.
- [ ] Un plan visuel complet exporté pour un script long.

### Semaine 8 : boucle d’apprentissage et finitions

- Règles apprises et pondération, saisie des A/B tests, expériences, revue mensuelle, apprentissage par la rétention.
- Tests automatisés des calculs (scores, pondération, opportunité), mise en production.

Critères d’acceptation :

- [ ] Une règle passe d’hypothèse à confirmée après la saisie d’un A/B test gagnant.
- [ ] L’app tourne en production sur Vercel et Supabase, et les tests passent.

## Limites connues et points à vérifier

Ces limites sont assumées dans la conception ; l’interface les signale là où elles comptent.

### Limites assumées

- TikTok : aucune donnée concurrente ; la rétention se limite à la durée moyenne et au taux de visionnage complet, sans courbe.
- Instagram : Business Discovery ne couvre que les comptes professionnels ; le taux d’abandon à 3 s est une métrique estimée, encore en développement ; les données de compte ne sont gardées que 90 jours.
- YouTube : résultats des A/B tests saisis à la main ; transcriptions des autres chaînes obtenues par Gemini (préversion, peut refuser certaines vidéos) ; rupture de définition de la vue au 24 août 2026 ; 10 000 unités et 100 recherches par jour pour toutes les marques réunies.
- Titres : aucune méthode ne prédit bien le gagnant, d’où l’A/B test systématique.
- Les traits gagnants de la niche sont des corrélations, donc des hypothèses jusqu’à preuve par un test.
- Les études citées portent sur d’autres modèles ou d’autres contextes (modèles open source, extraits littéraires, titres de presse, prépublications) : ce sont des ordres de grandeur, pas des garanties.
- Les algorithmes des plateformes changent : la fiche plateforme est à réviser tous les 3 mois.

### Points à vérifier au moment de coder

- [ ] Expiration au bout de 7 jours des jetons Google quand l’app OAuth est en mode « Testing ».
- [ ] Le mode développement Meta suffit pour des comptes dont l’utilisateur a un rôle dans l’app.
- [ ] Noms exacts des champs et conditions d’accès de l’Accounts API de TikTok for Business.
- [ ] Fiabilité de l’heuristique de détection des Shorts.
- [ ] Limites de débit de Business Discovery.
- [ ] Modèle d’embeddings : dimension, qualité en français, coût.
- [ ] Identifiants des modèles Claude à jour au moment du développement.
- [ ] Existence d’une API pour lire les résultats des A/B tests YouTube.

## Sources

Pages consultées lors des recherches du 20 décembre 2026.

- YouTube : [quotas de l’API Data](https://developers.google.com/youtube/v3/determine_quota_cost), [métriques de l’API Analytics](https://developers.google.com/youtube/analytics/metrics), [vues et vues engagées](https://blog.youtube/inside-youtube/engaged-views-youtube-explained/), [A/B tests de titres et miniatures](https://support.google.com/youtube/answer/16391400), [fonctionnement des recommandations](https://support.google.com/youtube/answer/16089387), [entretien avec Todd Beaupré](https://www.searchenginejournal.com/how-youtubes-recommendation-system-works-in-2025/538379/).
- Instagram : [Business Discovery](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-facebook-login/business-discovery), [statistiques des publications](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights), [limites des statistiques](https://developers.facebook.com/docs/instagram-platform/insights), [signaux cités par Adam Mosseri](https://www.socialmediatoday.com/news/instagram-shares-algorithm-2025/738034/), [Trial Reels](https://creators.instagram.com/blog/instagram-trial-reels).
- TikTok : [fonctionnement du fil Pour toi](https://newsroom.tiktok.com/en-us/how-tiktok-recommends-videos-for-you/), [objet vidéo de l’API](https://developers.tiktok.com/docs/en/tiktok-api-v2-video-object), [conditions de l’API de recherche](https://developers.tiktok.com/products/research-api), [champs de l’API for Business selon Adriel](https://docs.adriel.com/data-sources/o-z/tiktok-organic/data-reference.md), [délai des données selon Fivetran](https://fivetran.com/docs/connectors/applications/tiktok-organic/troubleshooting/video-metrics-not-matching-tiktok-website).
- Score de surperformance : [méthode par la médiane](https://bigideasdb.com/how-to-find-outlier-videos-on-youtube), [fréquence des cartons](https://www.overseeros.com/blog/how-often-youtube-videos-go-viral), [repères par âge et format](https://www.overseeros.com/blog/youtube-outlier-benchmark-report).
- Titres : [LOLA, version révisée](https://arxiv.org/abs/2406.02611), [régression sur embeddings](https://arxiv.org/pdf/2608.11912).
- Écriture : [exemples et fidélité au style](https://arxiv.org/abs/2509.24930v1), [fine-tuning et préférence des experts](https://arxiv.org/html/2601.18353v1).
- Miniatures : [visages et performance](https://www.searchenginejournal.com/do-faces-help-youtube-thumbnails-heres-what-the-data-says/563944/), [étude de 500 miniatures](https://vidiq.com/research/youtube-thumbnail-study/).
