import { z } from "zod";

/**
 * Output schemas of every prompt. runPrompt() sends them to Claude as a JSON
 * schema (structured outputs) and validates the reply with zod.
 * Keep them to plain objects/arrays/strings/numbers/booleans/enums.
 */

const str = z.string();
const strList = z.array(z.string());

export const videoFeaturesSchema = z.object({
  topic: str,
  angle: str,
  promise: str,
  audience: str,
  editorialFormat: z.enum(["tutorial", "list", "story", "reaction", "test", "comparison", "news", "other"]),
  emotion: str,
  summary: str,
  title: z.object({
    structure: z.enum(["question", "numbered_list", "how_to", "strong_statement", "contrast", "challenge", "result", "other"]),
    length: z.number(),
    hasNumber: z.boolean(),
    curiosityLoop: z.boolean(),
    contrast: z.boolean(),
  }),
  thumbnail: z.object({
    faces: z.number(),
    faceSize: z.enum(["none", "small", "medium", "large"]),
    emotion: str,
    eyeContact: z.boolean(),
    text: z.object({ present: z.boolean(), words: z.number(), content: str }),
    contrast: z.enum(["low", "medium", "high"]),
    dominantColors: strList,
    subjects: z.number(),
    composition: str,
    background: z.enum(["simple", "busy"]),
    keyObjects: strList,
    titleRelation: z.enum(["complements", "repeats", "unrelated"]),
    description: str,
  }),
  hook: z.object({ type: str, estimatedSeconds: z.number().nullable() }),
});

const writingProfile = z.object({
  summary: str,
  tone: str,
  persona: str,
  register: str,
  humor: str,
  address: z.enum(["tu", "vous", "mixte", "aucun"]),
  hookTypes: z.array(z.object({ type: str, description: str, examples: strList })),
  recurringStructures: strList,
  transitions: strList,
  ctaStyle: str,
  signatureExpressions: strList,
  forbidden: strList,
  rhythmRules: strList,
  excerpts: strList,
  titles: z.object({ preferredStructures: strList, length: str, forbiddenWords: strList }),
});

export const identityWritingSchema = writingProfile;

export const identityWritingReviseSchema = z.object({
  profile: writingProfile,
  changeSummary: str,
});

export const identityVisualSchema = z.object({
  summary: str,
  palette: z.array(z.object({ hex: str, role: str })),
  typography: z.object({ fonts: strList, onScreenTextStyle: str }),
  framing: strList,
  thumbnailStyle: z.object({ faces: str, emotion: str, textAmount: str, notes: str }),
  editingStyle: z.object({
    shotChangeEverySeconds: z.number().nullable(),
    shotTypes: strList,
    motionDesign: str,
    grading: str,
  }),
  maxShotSeconds: z.number().nullable(),
  recurringElements: strList,
  avoid: strList,
});

export const libraryDescribeSchema = z.object({
  description: str,
  kind: z.enum(["thumbnail", "frame", "photo", "graphic", "screenshot", "other"]),
  textOnImage: str,
  colors: strList,
  objects: strList,
});

/** Video imported from its link, watched by Gemini. Transcript last: it is by far the longest part. */
export const libraryBreakdownSchema = z.object({
  language: str,
  topic: str,
  angle: str,
  promise: str,
  summary: str,
  hook: z.object({ text: str, type: str, why: str, endSeconds: z.number() }),
  structure: z.array(z.object({ start: z.number(), role: str, content: str })),
  callToAction: str,
  visual: z.object({
    style: str,
    colors: strList,
    setting: str,
    framing: str,
    onScreenText: str,
    graphics: str,
    editing: str,
    pace: str,
    recurring: strList,
  }),
  scenes: z.array(z.object({ start: z.number(), description: str })),
  sound: z.object({ voice: str, music: str }),
  tags: strList,
  transcript: z.array(z.object({ start: z.number(), text: str })),
});

export const topicsLabelSchema = z.object({ label: str });

export const topicsAngleSchema = z.object({
  angle: str,
  promise: str,
  whyNow: str,
  formats: strList,
});

export const lockInMethods = ["proof_teaser", "desired_transformation", "quick_contrast", "objection_handling", "double_statement"] as const;

export const scriptPrepareSchema = z.object({
  assumptions: strList,
  questions: strList,
  avatar: z.object({ who: str, level: z.enum(["beginner", "intermediate", "expert"]), pain: str }),
  vocabularyLevel: str,
  title: z.object({ text: str, expectation: str }),
  points: z.array(z.object({ text: str, whyUnique: str, isBest: z.boolean(), isSecondBest: z.boolean() })),
  noveltyWarning: str.nullable(),
  aha: strList,
  ctaPlacement: str,
  hookRisk: str,
  lockInMethod: z.enum(lockInMethods),
  methodName: str.nullable(),
});

const scriptBlock = z.object({
  id: str,
  name: str,
  spoken: str,
  visual: str,
  onScreen: str,
  technique: str,
});

export const scriptWriteSchema = z.object({
  blocks: z.array(scriptBlock),
  hookVariants: z.array(z.object({ hook: str, lockIn: str, method: z.enum(lockInMethods) })),
  placeholders: strList,
});

export const scriptBlockSchema = z.object({ block: scriptBlock });

export const scriptCritiqueSchema = z.object({
  overall: z.number(),
  summary: str,
  criteria: z.array(
    z.object({
      id: str,
      label: str,
      score: z.number(),
      ok: z.boolean(),
      issue: str,
      fix: str,
      blockIds: strList,
    }),
  ),
});

export const scriptEditDiffSchema = z.object({
  summary: str,
  rules: z.array(z.object({ statement: str, scope: z.enum(["script", "hook", "title"]), example: str })),
});

export const titleStructures = ["question", "numbered_list", "how_to", "strong_statement", "contrast", "result", "challenge"] as const;

export const titlesGenerateSchema = z.object({
  titles: z.array(z.object({ text: str, structure: z.enum(titleStructures) })),
});

export const titlesPromiseSchema = z.object({
  results: z.array(z.object({ index: z.number(), kept: z.boolean(), reason: str })),
});

export const titlesRankSchema = z.object({
  ranking: z.array(z.object({ index: z.number(), score: z.number(), reason: str })),
});

export const hooksVariantsSchema = z.object({
  variants: z.array(z.object({ text: str, method: str })),
});

export const thumbnailConceptsSchema = z.object({
  concepts: z.array(
    z.object({
      idea: str,
      why: str,
      nicheTraits: strList,
      composition: z.object({ subject: str, position: str, faceSize: str, background: str }),
      emotion: str,
      gaze: str,
      text: str,
      typography: str,
      colors: z.array(z.object({ hex: str, role: str })),
      contrast: str,
      titleRelation: str,
      shotToFilm: str,
      layout: z.array(
        z.object({
          type: z.enum(["text", "face", "object", "shape", "background"]),
          label: str,
          x: z.number(),
          y: z.number(),
          w: z.number(),
          h: z.number(),
          color: str,
        }),
      ),
    }),
  ),
});

export const shotTypes = ["face_camera", "illustration", "motion_design", "screen_capture", "stock_archive", "full_screen_text"] as const;

export const visualsPlanSchema = z.object({
  segments: z.array(
    z.object({
      blockId: str,
      spoken: str,
      shotType: z.enum(shotTypes),
      description: str,
      framing: str,
      cameraMovement: str,
      onScreenText: str,
      transition: str,
      music: str,
      sfx: str,
      durationSeconds: z.number(),
      location: str,
      referenceItemId: str.nullable(),
      assetsNeeded: strList,
    }),
  ),
});

const evidenceItem = z.object({ text: str, evidence: strList, confidence: z.enum(["low", "medium", "high"]) });

export const reportSchema = z.object({
  title: str,
  summary: str,
  worked: z.array(evidenceItem),
  didntWork: z.array(evidenceItem),
  experiments: z.array(z.object({ hypothesis: str, variable: str, variants: strList, successCriterion: str })),
  topics: z.array(z.object({ label: str, reason: str })),
  cadenceAdvice: str,
  crossPlatform: z.array(z.object({ content: str, from: str, to: str, hookIdea: str })),
});

export const rulesReviewSchema = z.object({
  proposals: z.array(z.object({ ruleId: str, proposedStatus: z.enum(["hypothesis", "confirmed", "rejected"]), reason: str })),
});

export const PROMPT_SCHEMAS = {
  "video.features": videoFeaturesSchema,
  "identity.writing": identityWritingSchema,
  "identity.writing.revise": identityWritingReviseSchema,
  "identity.visual": identityVisualSchema,
  "library.describe": libraryDescribeSchema,
  "library.breakdown": libraryBreakdownSchema,
  "topics.label": topicsLabelSchema,
  "topics.angle": topicsAngleSchema,
  "script.prepare": scriptPrepareSchema,
  "script.write": scriptWriteSchema,
  "script.block": scriptBlockSchema,
  "script.critique": scriptCritiqueSchema,
  "script.rewrite": scriptWriteSchema,
  "script.transform": scriptWriteSchema,
  "script.editdiff": scriptEditDiffSchema,
  "titles.generate": titlesGenerateSchema,
  "titles.promise": titlesPromiseSchema,
  "titles.rank": titlesRankSchema,
  "hooks.variants": hooksVariantsSchema,
  "thumbnails.concepts": thumbnailConceptsSchema,
  "visuals.plan": visualsPlanSchema,
  "report.weekly": reportSchema,
  "report.monthly": reportSchema,
  "rules.review": rulesReviewSchema,
} as const;

export type PromptKey = keyof typeof PROMPT_SCHEMAS;
export type PromptOutput<K extends PromptKey> = z.infer<(typeof PROMPT_SCHEMAS)[K]>;

export type VideoBreakdown = z.infer<typeof libraryBreakdownSchema>;
export type VideoFeatures = z.infer<typeof videoFeaturesSchema>;
export type WritingProfile = z.infer<typeof writingProfile>;
export type VisualProfile = z.infer<typeof identityVisualSchema>;
export type ScriptPrep = z.infer<typeof scriptPrepareSchema>;
export type ScriptDraft = z.infer<typeof scriptWriteSchema>;
export type ScriptBlock = z.infer<typeof scriptBlock>;
export type ScriptCritique = z.infer<typeof scriptCritiqueSchema>;
export type ThumbnailConcept = z.infer<typeof thumbnailConceptsSchema>["concepts"][number];
export type VisualSegment = z.infer<typeof visualsPlanSchema>["segments"][number];
export type ReportOutput = z.infer<typeof reportSchema>;
export type LockInMethod = (typeof lockInMethods)[number];
export type TitleStructure = (typeof titleStructures)[number];
