import type { Platform } from "@/core/platforms/types";

/**
 * Static sheet "what each platform rewards", injected into prompts
 * (platformKnowledge). To review every 3 months.
 */
export const PLATFORM_KNOWLEDGE_REVIEWED_AT = "2026-12-20";

export const PLATFORM_KNOWLEDGE: Record<Platform, string> = {
  youtube: `YouTube : le système combine taux de clic, temps de visionnage et satisfaction mesurée par sondages et autres retours ; les poids ne sont pas publiés. Les A/B tests (Test & Compare, jusqu'à 3 titres, miniatures ou combinaisons) désignent le gagnant au temps de visionnage, pas au taux de clic : le piège à clics se paie.
Métrique cible en format long : temps de visionnage par impression (taux de clic × durée moyenne), avec la rétention relative comme garde-fou. Pour les Shorts : tenue des 3 premières secondes, taux de complétion, partages et likes rapportés à la portée.
Depuis le 24 août 2026, une vue publique compte dès la première image ; l'ancienne définition s'appelle « vue engagée ».`,
  instagram: `Instagram : d'après Adam Mosseri, les trois signaux principaux sont le temps de visionnage, les likes par personne touchée et les envois en message par personne touchée. Les likes pèsent un peu plus auprès des abonnés, les envois auprès des non-abonnés.
Métriques cibles pour les Reels : tenue des 3 premières secondes (1 − taux d'abandon), durée moyenne rapportée à la durée, partages et likes rapportés à la portée. Les Trial Reels sont montrés d'abord à des non-abonnés : outil de test des accroches et des sujets.`,
  tiktok: `TikTok : officiellement, regarder une vidéo longue jusqu'au bout est un signal fort, plus que des signaux faibles comme le pays ; les interactions (likes, partages, commentaires, abonnements) comptent ; aucune pondération publiée.
Métriques cibles : tenue des 3 premières secondes, taux de visionnage complet, partages et likes rapportés à la portée.`,
};

export const GENERAL_PRINCIPLES = `Principes : ne jamais optimiser uniquement les clics ou les vues ; l'objectif est la satisfaction du spectateur (temps de visionnage, rétention, partages). Ce qu'on observe chez les concurrents montre des corrélations, pas des causes : ce sont des hypothèses que seuls les tests confirment.`;

export function platformKnowledgeFor(platforms: Platform[]): string {
  const list = platforms.length > 0 ? platforms : (["youtube", "instagram", "tiktok"] as Platform[]);
  return [GENERAL_PRINCIPLES, ...list.map((p) => PLATFORM_KNOWLEDGE[p])].join("\n\n");
}
