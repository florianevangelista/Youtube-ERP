import { describe, expect, it } from "vitest";
import { median, percentileRank, quantile, rankNormalize } from "./stats";
import { nextSnapshotAt, scheduleBoundaries } from "./snapshot-schedule";
import { interpolateAt, isReliableInterpolation } from "./age-points";
import { computeChannelScores, primaryScore, scoreLevel, selectBase, sizeClass, type ScoringVideo } from "./outlier";
import { computeTraitLifts, channelLogLifts, type LiftVideo } from "./lift";
import { blendEffects, evaluateRuleStatus, formatEffect, ownWeight } from "./blending";
import { adequacy, freshness, normalizeStrengths, novelty, opportunityScore, rawStrength, saturation, type ClusterVideo } from "./opportunity";
import { assignToClusters, mergeClusters } from "./clustering";
import { traitsFromFeatures, traitScope } from "./traits";

const H = 3_600_000;
const D = 24 * H;

describe("stats", () => {
  it("median of odd and even sets, ignoring non finite", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([Number.NaN, 5])).toBe(5);
    expect(median([])).toBeNull();
  });
  it("median is robust to one old hit, unlike the mean", () => {
    expect(median([100, 110, 90, 105, 10_000])).toBe(105);
  });
  it("quantile and percentile rank", () => {
    expect(quantile([1, 2, 3, 4, 5], 0.9)).toBeCloseTo(4.6);
    expect(percentileRank(3, [1, 2, 3, 4, 5])).toBe(50);
  });
  it("rank normalization gives 1 to the max and averages ties", () => {
    expect(rankNormalize([10, 30, 20])).toEqual([1 / 3, 1, 2 / 3]);
    expect(rankNormalize([5, 5])).toEqual([0.75, 0.75]);
  });
});

describe("snapshot schedule", () => {
  const pub = new Date("2026-10-01T00:00:00Z");
  it("every 6 h during the first 72 h", () => {
    expect(nextSnapshotAt(pub, new Date(pub.getTime() + 1 * H), false)?.getTime()).toBe(pub.getTime() + 6 * H);
    expect(nextSnapshotAt(pub, new Date(pub.getTime() + 66 * H), false)?.getTime()).toBe(pub.getTime() + 72 * H);
  });
  it("then daily until D+30, weekly until D+90, then stop", () => {
    expect(nextSnapshotAt(pub, new Date(pub.getTime() + 72 * H), false)?.getTime()).toBe(pub.getTime() + 4 * D);
    expect(nextSnapshotAt(pub, new Date(pub.getTime() + 30 * D), false)?.getTime()).toBe(pub.getTime() + 37 * D);
    expect(nextSnapshotAt(pub, new Date(pub.getTime() + 88 * D), false)?.getTime()).toBe(pub.getTime() + 90 * D);
    expect(nextSnapshotAt(pub, new Date(pub.getTime() + 90 * D), false)).toBeNull();
  });
  it("own videos keep a monthly capture", () => {
    const next = nextSnapshotAt(pub, new Date(pub.getTime() + 95 * D), true);
    expect(next?.getTime()).toBe(pub.getTime() + 120 * D);
    const old = nextSnapshotAt(pub, new Date(pub.getTime() + 500 * D), true);
    expect(old?.getTime()).toBe(pub.getTime() + 530 * D);
  });
  it("boundaries are sorted", () => {
    const b = scheduleBoundaries(pub, true).map((d) => d.getTime());
    expect([...b].sort((x, y) => x - y)).toEqual(b);
  });
});

describe("age points", () => {
  it("interpolates linearly between framing snapshots", () => {
    const v = interpolateAt([{ ageHours: 18, views: 900 }, { ageHours: 30, views: 1500 }], 24);
    expect(v?.value).toBeCloseTo(1200);
    expect(v && isReliableInterpolation(v, 24)).toBe(true);
  });
  it("uses (0 h, 0 views) as lower bound", () => {
    expect(interpolateAt([{ ageHours: 48, views: 480 }], 24)?.value).toBeCloseTo(240);
  });
  it("returns null when the age is not reached", () => {
    expect(interpolateAt([{ ageHours: 10, views: 100 }], 24)).toBeNull();
  });
  it("flags large gaps as unreliable", () => {
    const v = interpolateAt([{ ageHours: 500, views: 5000 }], 168)!;
    expect(isReliableInterpolation(v, 168)).toBe(false);
  });
});

function video(id: string, dayOffset: number, d7Views: number, extra: Partial<ScoringVideo> = {}): ScoringVideo {
  return {
    id,
    channelId: "c1",
    platform: "youtube",
    format: "long",
    viewEra: "post_2026_08_24",
    publishedAt: new Date(Date.UTC(2026, 8, 1) + dayOffset * D),
    snapshots: [
      { ageHours: 150, views: d7Views * 0.9 },
      { ageHours: 168, views: d7Views },
      { ageHours: 200, views: d7Views * 1.1 },
    ],
    currentViews: d7Views * 1.1,
    currentAgeHours: 200,
    likes: d7Views * 0.05,
    comments: d7Views * 0.01,
    ...extra,
  };
}

describe("outperformance score", () => {
  it("size classes", () => {
    expect(sizeClass(9_999)).toBe("micro");
    expect(sizeClass(10_000)).toBe("small");
    expect(sizeClass(999_999)).toBe("mid");
    expect(sizeClass(1_000_000)).toBe("large");
    expect(sizeClass(null)).toBeNull();
  });

  it("base = latest preceding videos, excluding the target", () => {
    const vids = Array.from({ length: 25 }, (_, i) => ({ id: `v${i}`, publishedAt: new Date(Date.UTC(2026, 0, 1) + i * D) }));
    const base = selectBase(vids[24]!, vids);
    expect(base).toHaveLength(20);
    expect(base.map((b) => b.id)).not.toContain("v24");
    expect(base[0]!.id).toBe("v23");
  });

  it("score = D+7 views / median of the base, hand-checked", () => {
    // 10 videos at 1,000 views and one at 5,000 views
    const vids = [...Array.from({ length: 10 }, (_, i) => video(`n${i}`, i, 1000)), video("hit", 11, 5000)];
    const { scores } = computeChannelScores(vids);
    const hit = scores.find((s) => s.videoId === "hit" && s.agePoint === "d7")!;
    expect(hit.score).toBeCloseTo(5);
    expect(hit.baselineMedian).toBeCloseTo(1000);
    expect(hit.confidence).toBe("high");
    const normal = scores.find((s) => s.videoId === "n3" && s.agePoint === "d7")!;
    expect(normal.score).toBeCloseTo(1);
  });

  it("low confidence below 5 videos in the base", () => {
    const vids = [video("a", 0, 1000), video("b", 1, 2000), video("c", 2, 3000)];
    const { scores } = computeChannelScores(vids);
    const c = scores.find((s) => s.videoId === "c" && s.agePoint === "d7")!;
    expect(c.confidence).toBe("low");
    expect(c.score).toBeCloseTo(3000 / 1500);
  });

  it("never mixes YouTube view eras in a base", () => {
    const pre = Array.from({ length: 6 }, (_, i) => video(`p${i}`, i, 100, { viewEra: "pre_2026_08_24" }));
    const post = Array.from({ length: 6 }, (_, i) => video(`q${i}`, 20 + i, 1000));
    const { scores } = computeChannelScores([...pre, ...post]);
    const q = scores.find((s) => s.videoId === "q5" && s.agePoint === "d7")!;
    expect(q.score).toBeCloseTo(1); // compared with post-era videos only
    const p = scores.find((s) => s.videoId === "p5" && s.agePoint === "d7")!;
    expect(p.confidence).toBe("approx");
  });

  it("separates formats", () => {
    const longs = Array.from({ length: 6 }, (_, i) => video(`l${i}`, i, 1000));
    const shorts = Array.from({ length: 6 }, (_, i) => video(`s${i}`, i, 50_000, { format: "short" }));
    const { scores } = computeChannelScores([...longs, ...shorts]);
    expect(scores.find((s) => s.videoId === "s2" && s.agePoint === "d7")!.score).toBeCloseTo(1);
  });

  it("primary score prefers D+7", () => {
    expect(primaryScore([{ agePoint: "d1" as const }, { agePoint: "d7" as const }])?.agePoint).toBe("d7");
    expect(primaryScore([{ agePoint: "current_band" as const }])?.agePoint).toBe("current_band");
  });

  it("display thresholds", () => {
    expect(scoreLevel(10)).toBe("exceptional");
    expect(scoreLevel(5)).toBe("strong");
    expect(scoreLevel(2)).toBe("watch");
    expect(scoreLevel(0.5)).toBe("under");
  });
});

describe("intra-channel lift", () => {
  function channel(id: string): LiftVideo[] {
    // strong videos have a face, weak ones don't
    return [
      ...Array.from({ length: 3 }, (_, i) => ({ videoId: `${id}-s${i}`, channelId: id, score: 4, traits: { "thumbnail.face": true } })),
      ...Array.from({ length: 3 }, (_, i) => ({ videoId: `${id}-w${i}`, channelId: id, score: 0.5, traits: { "thumbnail.face": false } })),
      { videoId: `${id}-m`, channelId: id, score: 1, traits: { "thumbnail.face": true } },
    ];
  }
  it("computes a positive log lift per channel", () => {
    const r = channelLogLifts(channel("a")).get("thumbnail.face")!;
    // (3+0.5)/(3+1) / ((0+0.5)/(3+1)) = 7
    expect(Math.exp(r.logLift)).toBeCloseTo(7);
  });
  it("keeps a trait only with >= 5 channels and >= 20 videos", () => {
    const four = ["a", "b", "c", "d"].flatMap(channel);
    expect(computeTraitLifts(four)).toHaveLength(0);
    // 6 channels × 3 videos with the trait = 18 < 20: rejected
    expect(computeTraitLifts(["a", "b", "c", "d", "e", "f"].flatMap(channel))).toHaveLength(0);
    const seven = ["a", "b", "c", "d", "e", "f", "g"].flatMap(channel);
    const lifts = computeTraitLifts(seven);
    expect(lifts[0]!.trait).toBe("thumbnail.face");
    expect(lifts[0]!.channels).toBe(7);
    expect(lifts[0]!.ciLow).toBeGreaterThan(0);
  });
});

describe("niche / brand blending", () => {
  it("E = (n·E_brand + k·E_niche)/(n + k)", () => {
    expect(blendEffects({ nicheEffect: 0.2, ownEffect: 0.4, ownN: 15, k: 15 })).toBeCloseTo(0.3);
    expect(blendEffects({ nicheEffect: 0.2, ownEffect: null, ownN: 0 })).toBe(0.2);
    expect(blendEffects({ nicheEffect: null, ownEffect: 0.1, ownN: 3 })).toBe(0.1);
    expect(ownWeight(15)).toBeCloseTo(0.5);
  });
  it("rule status transitions", () => {
    expect(evaluateRuleStatus({ current: "hypothesis", abTestOutcome: "supports", ownEffect: null, ownN: 0, nicheEffect: 0.1 })).toBe("confirmed");
    expect(evaluateRuleStatus({ current: "confirmed", abTestOutcome: "contradicts", ownEffect: null, ownN: 0, nicheEffect: 0.1 })).toBe("rejected");
    expect(evaluateRuleStatus({ current: "hypothesis", ownEffect: 0.2, ownN: 10, nicheEffect: 0.1 })).toBe("confirmed");
    expect(evaluateRuleStatus({ current: "hypothesis", ownEffect: 0.2, ownN: 9, nicheEffect: 0.1 })).toBe("hypothesis");
  });
  it("formats effects", () => {
    expect(formatEffect(Math.log(1.12))).toBe("+12 %");
    expect(formatEffect(null)).toBe("n/d");
  });
});

describe("opportunity score", () => {
  const vids: ClusterVideo[] = [
    { videoId: "a", channelId: "c1", score: 4, percentileInClass: 100, ageDays: 0, velocityScore: 3 },
    { videoId: "b", channelId: "c2", score: 2, percentileInClass: 50, ageDays: 30, velocityScore: null },
    { videoId: "c", channelId: "c2", score: 0.5, percentileInClass: 10, ageDays: 10, velocityScore: null },
  ];
  it("strength rewards distinct channels", () => {
    // log2(4)*1 + log2(2)*0.5 = 2.5 ; bonus 1 + 0.25 = 1.25
    expect(rawStrength(vids)).toBeCloseTo(3.125);
    expect(normalizeStrengths([0, 3, 1])).toEqual([0, 1, 2 / 3]);
  });
  it("freshness decays with a 30-day half-life and adds a velocity bonus", () => {
    // decay (1 + 0.5)/2 = 0.75, + 0.2 bonus
    expect(freshness(vids)).toBeCloseTo(0.95);
  });
  it("saturation and novelty", () => {
    expect(saturation(vids)).toBeCloseTo(1 / 3);
    expect(novelty(0.9)).toBe(0.3);
    expect(novelty(0.5)).toBe(1);
  });
  it("fit blends brand winners once 10 videos are published", () => {
    expect(adequacy({ nicheSimilarity: 0.6, ownWinnersSimilarity: 0.9, ownPublished: 5 })).toBeCloseTo(0.6);
    expect(adequacy({ nicheSimilarity: 0.6, ownWinnersSimilarity: 0.9, ownPublished: 15, k: 15 })).toBeCloseTo(0.75);
  });
  it("O = F^wF R^wR A^wA (1-Sat)^wS N", () => {
    const o = opportunityScore({ F: 1, R: 0.5, A: 0.8, Sat: 0.2, N: 1 });
    expect(o).toBeCloseTo(Math.pow(0.5, 0.7) * 0.8 * Math.pow(0.8, 0.5));
    expect(opportunityScore({ F: 1, R: 1, A: 1, Sat: 0, N: 0.3 })).toBeCloseTo(0.3);
  });
});

describe("topic clustering", () => {
  it("assigns to the closest group above the threshold, else opens a group", () => {
    let n = 0;
    const clusters = assignToClusters(
      [
        { id: "a", vector: [1, 0, 0] },
        { id: "b", vector: [0.95, 0.05, 0] },
        { id: "c", vector: [0, 1, 0] },
      ],
      [],
      { threshold: 0.8, newId: () => `k${n++}` },
    );
    expect(clusters).toHaveLength(2);
    expect(clusters[0]!.members.map((m) => m.id)).toEqual(["a", "b"]);
  });
  it("merges close groups", () => {
    const { clusters, merged } = mergeClusters([
      { id: "x", centroid: [1, 0], members: [{ id: "a", similarity: 1 }, { id: "b", similarity: 1 }] },
      { id: "y", centroid: [0.99, 0.01], members: [{ id: "c", similarity: 1 }] },
      { id: "z", centroid: [0, 1], members: [{ id: "d", similarity: 1 }] },
    ]);
    expect(clusters).toHaveLength(2);
    expect(merged.get("y")).toBe("x");
  });
});

describe("traits", () => {
  it("extracts boolean traits from a feature sheet", () => {
    const t = traitsFromFeatures({
      editorialFormat: "tutorial",
      title: { structure: "question", length: 40, hasNumber: true },
      thumbnail: { faces: 1, faceSize: "large", text: { present: true, words: 2 }, contrast: "high" },
    });
    expect(t["topic.format=tutorial"]).toBe(true);
    expect(t["title.structure=question"]).toBe(true);
    expect(t["thumbnail.face"]).toBe(true);
    expect(t["thumbnail.text<=3_words"]).toBe(true);
    expect(traitScope("thumbnail.face")).toBe("thumbnail");
    expect(traitScope("topic.format=list")).toBe("topic");
  });
});
