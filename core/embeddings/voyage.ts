import "server-only";
import { requireEnv, serverEnv } from "@/core/config/env";
import { RetryLaterError } from "@/core/jobs/types";

/** Dimension fixed by the database schema (vector(1024)). */
export const EMBEDDING_DIMENSION = 1024;

export function embeddingModel(): string {
  // To confirm in the Voyage documentation at build time (see README).
  return serverEnv().VOYAGE_MODEL ?? "voyage-3.5";
}

const ENDPOINT = "https://api.voyageai.com/v1/embeddings";
const BATCH = 64;

type VoyageResponse = { data: { embedding: number[]; index: number }[]; usage?: { total_tokens: number } };

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

async function embedBatch(texts: string[], inputType: "document" | "query"): Promise<number[][]> {
  const apiKey = requireEnv("VOYAGE_API_KEY");
  let lastStatus = 0;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        input: texts,
        model: embeddingModel(),
        input_type: inputType,
        output_dimension: EMBEDDING_DIMENSION,
        truncation: true,
      }),
    });
    if (res.status === 429 || res.status >= 500) {
      lastStatus = res.status;
      await sleep(1000 * Math.pow(2, attempt));
      continue;
    }
    if (!res.ok) {
      throw new Error(`Voyage AI ${res.status} : ${(await res.text()).slice(0, 300)}`);
    }
    const json = (await res.json()) as VoyageResponse;
    const out = new Array<number[]>(texts.length);
    for (const item of json.data) out[item.index] = item.embedding;
    if (out.some((v) => !v || v.length !== EMBEDDING_DIMENSION)) {
      throw new Error(`Voyage AI : dimension inattendue (attendu ${EMBEDDING_DIMENSION})`);
    }
    return out;
  }
  // Accounts without a payment method only get a few requests per minute:
  // jobs wait for the next window instead of counting a failed attempt.
  throw new RetryLaterError(
    lastStatus === 429 ? "Voyage AI : limite d'appels par minute atteinte, reprise automatique dans une minute." : `Voyage AI indisponible (${lastStatus}), reprise automatique.`,
    new Date(Date.now() + 65_000),
  );
}

/** Embeds texts in batches. Empty strings are replaced by a single space. */
export async function embedTexts(texts: string[], inputType: "document" | "query" = "document"): Promise<number[][]> {
  const clean = texts.map((t) => (t.trim() === "" ? " " : t.slice(0, 30_000)));
  const out: number[][] = [];
  for (let i = 0; i < clean.length; i += BATCH) {
    out.push(...(await embedBatch(clean.slice(i, i + BATCH), inputType)));
  }
  return out;
}

export async function embedQuery(text: string): Promise<number[]> {
  const [v] = await embedTexts([text], "query");
  return v!;
}
