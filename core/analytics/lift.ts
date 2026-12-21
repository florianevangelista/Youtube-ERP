import { mean, quantile, seededRandom } from "./stats";

/**
 * Intra-channel comparison. Comparing hits and flops of the SAME channel
 * neutralizes size, audience and production quality; what is left is the
 * effect of topic and packaging.
 *  1. per channel: strong videos (score >= 3 or top 10 % of the channel) vs
 *     weak videos (score <= 0.7), same format and era (caller's grouping);
 *  2. per trait: lift = freq among strong / freq among weak, channel by channel;
 *  3. average across channels with equal weight per channel (on log lift);
 *  4. keep a trait seen in >= 5 channels and >= 20 videos; bootstrap over
 *     channels for the uncertainty.
 */
export type LiftVideo = { videoId: string; channelId: string; score: number; traits: Record<string, boolean> };

export type TraitLift = {
  trait: string;
  logLift: number;
  lift: number;
  channels: number;
  videos: number;
  strongVideos: number;
  ciLow: number;
  ciHigh: number;
  evidenceVideoIds: string[];
};

export type LiftOptions = {
  strongScore?: number;
  weakScore?: number;
  topShare?: number;
  minChannels?: number;
  minVideos?: number;
  bootstrapSamples?: number;
  seed?: number;
};

export function splitStrongWeak(videos: LiftVideo[], options: LiftOptions = {}) {
  const strongScore = options.strongScore ?? 3;
  const weakScore = options.weakScore ?? 0.7;
  const topShare = options.topShare ?? 0.1;
  const sorted = [...videos].sort((a, b) => b.score - a.score);
  const topCount = Math.max(1, Math.floor(sorted.length * topShare));
  const topIds = new Set(sorted.slice(0, topCount).map((v) => v.videoId));
  const strong = videos.filter((v) => v.score >= strongScore || (topIds.has(v.videoId) && v.score > 1));
  const weak = videos.filter((v) => v.score <= weakScore);
  return { strong, weak };
}

/** Per-channel log lift of each trait, with add-0.5 smoothing to avoid zeros. */
export function channelLogLifts(videos: LiftVideo[], options: LiftOptions = {}): Map<string, { logLift: number; n: number; strongIds: string[] }> {
  const { strong, weak } = splitStrongWeak(videos, options);
  const out = new Map<string, { logLift: number; n: number; strongIds: string[] }>();
  if (strong.length === 0 || weak.length === 0) return out;
  const traits = new Set<string>();
  for (const v of [...strong, ...weak]) for (const [k, present] of Object.entries(v.traits)) if (present) traits.add(k);
  for (const trait of traits) {
    const s = strong.filter((v) => v.traits[trait]).length;
    const w = weak.filter((v) => v.traits[trait]).length;
    const fs = (s + 0.5) / (strong.length + 1);
    const fw = (w + 0.5) / (weak.length + 1);
    out.set(trait, {
      logLift: Math.log(fs / fw),
      n: s + w,
      strongIds: strong.filter((v) => v.traits[trait]).map((v) => v.videoId),
    });
  }
  return out;
}

export function computeTraitLifts(videos: LiftVideo[], options: LiftOptions = {}): TraitLift[] {
  const minChannels = options.minChannels ?? 5;
  const minVideos = options.minVideos ?? 20;
  const samples = options.bootstrapSamples ?? 500;
  const rand = seededRandom(options.seed ?? 42);

  const byChannel = new Map<string, LiftVideo[]>();
  for (const v of videos) byChannel.set(v.channelId, [...(byChannel.get(v.channelId) ?? []), v]);

  const perTrait = new Map<string, { channel: string; logLift: number; n: number; strongIds: string[] }[]>();
  for (const [channel, vids] of byChannel) {
    for (const [trait, r] of channelLogLifts(vids, options)) {
      perTrait.set(trait, [...(perTrait.get(trait) ?? []), { channel, ...r }]);
    }
  }

  const out: TraitLift[] = [];
  for (const [trait, rows] of perTrait) {
    const videosCount = rows.reduce((s, r) => s + r.n, 0);
    if (rows.length < minChannels || videosCount < minVideos) continue;
    const values = rows.map((r) => r.logLift);
    const avg = mean(values)!;
    const boot: number[] = [];
    for (let i = 0; i < samples; i++) {
      const pick: number[] = [];
      for (let j = 0; j < values.length; j++) pick.push(values[Math.floor(rand() * values.length)]!);
      boot.push(mean(pick)!);
    }
    out.push({
      trait,
      logLift: avg,
      lift: Math.exp(avg),
      channels: rows.length,
      videos: videosCount,
      strongVideos: rows.reduce((s, r) => s + r.strongIds.length, 0),
      ciLow: quantile(boot, 0.05)!,
      ciHigh: quantile(boot, 0.95)!,
      evidenceVideoIds: rows.flatMap((r) => r.strongIds).slice(0, 10),
    });
  }
  return out.sort((a, b) => Math.abs(b.logLift) - Math.abs(a.logLift));
}

/** Confidence of a niche lift from its interval and its support. */
export function liftConfidence(l: Pick<TraitLift, "ciLow" | "ciHigh" | "channels">): "low" | "medium" | "high" {
  const excludesZero = l.ciLow > 0 || l.ciHigh < 0;
  if (excludesZero && l.channels >= 10) return "high";
  if (excludesZero) return "medium";
  return "low";
}
