import "server-only";
import { fitRidge, holdoutSplit, knnPredict, pairwiseAccuracy, ridgePredict, KNN_MIN_TITLES, RIDGE_MIN_TITLES, type ScoredTitle } from "@/core/analytics/titles";

export type ScoringModel =
  | { method: "claude" }
  | { method: "knn"; corpus: ScoredTitle[]; accuracy: number | null }
  | { method: "ridge"; model: { weights: number[]; bias: number }; accuracy: number | null; knnAccuracy: number | null };

/**
 * Chooses the title scoring method from the size of the scored niche corpus.
 * Ridge is kept only if it beats kNN on held-out pairwise accuracy.
 */
export function chooseModel(corpus: ScoredTitle[]): ScoringModel {
  if (corpus.length < KNN_MIN_TITLES) return { method: "claude" };
  const { train, test } = holdoutSplit(corpus, 0.2);
  const knnAcc = pairwiseAccuracy(
    test.map((t) => ({ channelId: t.channelId, actual: Math.log(t.score), predicted: knnPredict(t.vector, train)?.logScore ?? 0 })),
  );
  if (corpus.length < RIDGE_MIN_TITLES) return { method: "knn", corpus, accuracy: knnAcc };
  const model = fitRidge(train.map((t) => t.vector), train.map((t) => Math.log(t.score)), 1);
  const ridgeAcc = pairwiseAccuracy(test.map((t) => ({ channelId: t.channelId, actual: Math.log(t.score), predicted: ridgePredict(model, t.vector) })));
  if (ridgeAcc != null && knnAcc != null && ridgeAcc > knnAcc) {
    return { method: "ridge", model: fitRidge(corpus.map((t) => t.vector), corpus.map((t) => Math.log(t.score)), 1), accuracy: ridgeAcc, knnAccuracy: knnAcc };
  }
  return { method: "knn", corpus, accuracy: knnAcc };
}
