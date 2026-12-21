import { z } from "zod";

/** Per-brand settings stored in brands.settings (merged with these defaults). */
export const brandSettingsSchema = z.object({
  watch: z
    .object({
      weights: z
        .object({ wF: z.number().min(0).max(3), wR: z.number().min(0).max(3), wA: z.number().min(0).max(3), wS: z.number().min(0).max(3) })
        .default({ wF: 1, wR: 0.7, wA: 1, wS: 0.5 }),
      clusterThreshold: z.number().min(0.5).max(0.99).default(0.8),
      halfLifeDays: z.number().min(1).max(365).default(30),
      windowDays: z.number().min(14).max(365).default(90),
    })
    .default({ weights: { wF: 1, wR: 0.7, wA: 1, wS: 0.5 }, clusterThreshold: 0.8, halfLifeDays: 30, windowDays: 90 }),
  k: z.number().min(1).max(200).default(15),
  retentionDropFactor: z.number().min(1.1).max(10).default(2),
  alerts: z
    .object({
      ownOutperform: z.number().default(2),
      ownUnderperform: z.number().default(0.5),
      trackedOutlier: z.number().default(5),
    })
    .default({ ownOutperform: 2, ownUnderperform: 0.5, trackedOutlier: 5 }),
  resources: z
    .object({
      faceCamera: z.boolean().default(true),
      stockFootage: z.boolean().default(false),
      motionDesign: z.boolean().default(false),
      screenCaptures: z.boolean().default(true),
      illustrations: z.boolean().default(false),
      notes: z.string().default(""),
    })
    .default({ faceCamera: true, stockFootage: false, motionDesign: false, screenCaptures: true, illustrations: false, notes: "" }),
});

export type BrandSettings = z.infer<typeof brandSettingsSchema>;

export function parseBrandSettings(raw: unknown): BrandSettings {
  const result = brandSettingsSchema.safeParse(raw ?? {});
  return result.success ? result.data : brandSettingsSchema.parse({});
}

export const RESOURCE_LABELS: Record<keyof Omit<BrandSettings["resources"], "notes">, string> = {
  faceCamera: "Face caméra possible",
  stockFootage: "Banque d'images / archives",
  motionDesign: "Motion design",
  screenCaptures: "Captures d'écran",
  illustrations: "Illustrations",
};
