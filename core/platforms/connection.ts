export type CandidateAccount = { externalId: string; name: string };

export type LinkedAccount = {
  id: string;
  brandId: string;
  externalId: string;
  authMethod: string;
  status: string;
  handle: string | null;
  name: string;
};

export type ConnectionChoice =
  | { ok: true; externalId: string; moveAccountId: string | null }
  | { ok: false; error: string };

const normalize = (handle: string | null) => handle?.trim().replace(/^@/, "").toLowerCase() || null;

/**
 * Picks the account to save after an OAuth connection. A brand has a single
 * live account per platform; one login can return several (Instagram returns
 * every authorized page). `linked` holds, for this platform, the accounts of
 * the brand and the rows of the candidates, whatever their brand.
 */
export function chooseAccount(input: {
  brandId: string;
  authMethod: string;
  candidates: (CandidateAccount & { handle: string | null })[];
  linked: LinkedAccount[];
}): ConnectionChoice {
  const { brandId, authMethod, candidates } = input;
  const live = input.linked.filter((l) => l.status !== "disconnected");

  // Same connector already live: only a reconnection of the same account.
  const current = live.find((l) => l.brandId === brandId && l.authMethod === authMethod);
  if (current) {
    if (candidates.some((c) => c.externalId === current.externalId)) return { ok: true, externalId: current.externalId, moveAccountId: null };
    return { ok: false, error: `« ${current.name} » est déjà connecté à cette marque. Déconnectez-le d'abord pour en choisir un autre, ou créez une deuxième marque.` };
  }

  const taken = new Set(live.filter((l) => l.brandId !== brandId && l.authMethod === authMethod).map((l) => l.externalId));
  const free = candidates.filter((c) => !taken.has(c.externalId));
  if (free.length === 0) {
    return { ok: false, error: `Déjà relié à une autre marque : ${candidates.map((c) => c.name).join(", ")}. Déconnectez-le d'abord dans cette autre marque.` };
  }
  if (free.length > 1) {
    return { ok: false, error: `Plusieurs comptes autorisés (${free.map((c) => c.name).join(", ")}) : recommencez en n'autorisant que celui de cette marque.` };
  }
  const chosen = free[0]!;

  // Second connector of the same platform (TikTok Login Kit + Business): same profile only.
  const sibling = live.find((l) => l.brandId === brandId && l.authMethod !== authMethod);
  const a = normalize(sibling?.handle ?? null);
  const b = normalize(chosen.handle);
  if (sibling && a && b && a !== b) {
    return { ok: false, error: `« ${sibling.name} » est déjà connecté à cette marque sur cette plateforme. Connectez le même compte, ou déconnectez-le d'abord.` };
  }

  const previous = input.linked.find((l) => l.externalId === chosen.externalId && l.authMethod === authMethod);
  return { ok: true, externalId: chosen.externalId, moveAccountId: previous && previous.brandId !== brandId ? previous.id : null };
}
