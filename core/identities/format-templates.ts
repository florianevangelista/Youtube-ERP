/**
 * Default structure templates by format. The default is the user's 7-block
 * formula (block 0 is the preparation, done before writing).
 */
export type TemplateFormat = "youtube_long" | "short" | "reel" | "tiktok" | "carousel";

export type TemplateBlock = {
  id: string;
  name: string;
  role: string;
  targetSeconds: number | null;
  rules: string[];
};

export const TEMPLATE_FORMAT_LABELS: Record<TemplateFormat, string> = {
  youtube_long: "YouTube long",
  short: "Short",
  reel: "Reel",
  tiktok: "TikTok",
  carousel: "Carrousel",
};

const HOOK: TemplateBlock = {
  id: "hook",
  name: "1. Accroche",
  role: "0 à 3 s",
  targetSeconds: 3,
  rules: [
    "Un visuel qui tranche avec le fil.",
    "Quelques mots à l'écran.",
    "Une première phrase qui confirme le titre, fait une promesse forte liée au résultat voulu, interpelle l'avatar et ouvre une question grande et pertinente.",
  ],
};

const LOCK_IN: TemplateBlock = {
  id: "lock_in",
  name: "2. Lock-in zone",
  role: "Phrases 2 à 4",
  targetSeconds: 8,
  rules: [
    "1 à 3 phrases qui font monter la curiosité.",
    "Méthode choisie selon le risque de l'accroche : teaser de preuve, transformation désirée, contraste rapide, traitement d'objection, double affirmation ; la « boîte magique » se combine avec toutes.",
    "Ne jamais dire « lock-in zone » au spectateur.",
  ],
};

const BRIDGE: TemplateBlock = {
  id: "bridge",
  name: "3. Pont d'intro",
  role: "Surtout en format long",
  targetSeconds: 20,
  rules: ["Croyance commune puis contre-pied.", "Crédibilité en une phrase.", "Plan annoncé."],
};

const BODY: TemplateBlock = {
  id: "body",
  name: "4. Corps",
  role: "Les points",
  targetSeconds: null,
  rules: [
    "Pour chaque point : contexte, enjeux, application, exemple, principe, relance vers le point suivant.",
    "Ordre : 2e meilleur point, meilleur point, puis le reste.",
    "Donner des faits qui laissent deviner, puis surprendre. Fermer toutes les boucles ouvertes.",
  ],
};

const CTA: TemplateBlock = {
  id: "cta",
  name: "5. CTA intégré",
  role: "Après le 2e « aha »",
  targetSeconds: 10,
  rules: [
    "Poser la douleur que le point vient de soulever.",
    "Présenter la ressource comme la suite logique.",
    "Reprendre sans rupture.",
  ],
};

const OUTRO: TemplateBlock = {
  id: "outro",
  name: "6. Outro",
  role: "Fin",
  targetSeconds: 15,
  rules: [
    "Résumer chaque point en une phrase.",
    "Rappeler la douleur résolue.",
    "Finir sur une note haute. Un dernier CTA aligné peut suivre.",
  ],
};

const SHORT_BLOCKS: TemplateBlock[] = [
  HOOK,
  { ...LOCK_IN, rules: [...LOCK_IN.rules, "En format court, le pont d'intro se fond dans la lock-in zone."] },
  {
    ...BODY,
    name: "4. Corps (un point)",
    targetSeconds: 35,
    rules: [
      "Un seul point : douleur et émotion, échec des méthodes classiques, nouveau mécanisme nommé, résultats réels (ou emplacement de preuve).",
    ],
  },
  { ...CTA, targetSeconds: 8, rules: ["CTA court qui découle du point."] },
];

export function defaultTemplate(format: TemplateFormat): { name: string; blocks: TemplateBlock[] } {
  switch (format) {
    case "youtube_long":
      return { name: "Formule en 7 blocs — format long", blocks: [HOOK, LOCK_IN, BRIDGE, BODY, CTA, OUTRO] };
    case "short":
    case "reel":
    case "tiktok":
      return { name: `Formule en 7 blocs — ${TEMPLATE_FORMAT_LABELS[format]} (110 à 160 mots pour 60 s)`, blocks: SHORT_BLOCKS };
    case "carousel":
      return {
        name: "Carrousel",
        blocks: [
          { id: "cover", name: "Couverture", role: "Slide 1", targetSeconds: null, rules: ["Promesse forte, quelques mots."] },
          { id: "slides", name: "Slides", role: "Un point par slide", targetSeconds: null, rules: ["Une idée par slide, relance vers la suivante."] },
          { id: "cta", name: "Dernière slide", role: "CTA", targetSeconds: null, rules: ["Récap et CTA aligné."] },
        ],
      };
  }
}

export const PREPARATION_RULES = [
  "Avatar et douleur en une phrase, niveau de vocabulaire.",
  "Titre et attente exacte qu'il crée.",
  "3 à 6 points uniques (1 en format court), sans déjà-vu ; si rien n'est neuf, le dire et proposer un angle plus original.",
  "Ordre : 2e meilleur point, meilleur point, puis le reste. Deux « aha » placés tôt.",
  "Emplacement du CTA. Nom de la méthode si le contenu s'y prête (« boîte magique »).",
];

export const LOCK_IN_TABLE = [
  { risk: "Promesse forte mais douteuse, preuve chiffrée disponible", method: "proof_teaser", label: "Teaser de preuve" },
  { risk: "Promesse forte mais douteuse, sans chiffre", method: "desired_transformation", label: "Transformation désirée" },
  { risk: "Prémisse un peu fade", method: "quick_contrast", label: "Contraste rapide : croyance commune, puis l'alternative" },
  { risk: "Objection évidente qui fera partir", method: "objection_handling", label: "Traitement d'objection immédiat" },
  { risk: "Promesse floue ou concept nouveau", method: "double_statement", label: "Double affirmation : redire la promesse autrement" },
] as const;

export const LOCK_IN_LABELS: Record<string, string> = Object.fromEntries(LOCK_IN_TABLE.map((r) => [r.method, r.label]));

export function templateFormatFor(contentFormat: "short" | "long", platform: string): TemplateFormat {
  if (contentFormat === "long") return "youtube_long";
  if (platform === "instagram") return "reel";
  if (platform === "tiktok") return "tiktok";
  return "short";
}
