import { z } from "zod";

export const ideaSourceSchema = z.object({
  title: z.string(),
  url: z.string().optional(),
  note: z.string().optional(),
});

export const generatedIdeaSchema = z.object({
  name: z.string().min(1),
  problem: z.string().min(1),
  mvp_features: z.array(z.string().min(1)).min(1),
  monetization: z.string().min(1),
  sources: z.array(ideaSourceSchema).default([]),
});

export const ideaBatchSchema = z.object({
  ideas: z.array(generatedIdeaSchema).min(1),
});

export type IdeaBatch = z.infer<typeof ideaBatchSchema>;

/**
 * Extract a JSON object from arbitrary model output (handles ``` fences and
 * surrounding prose by grabbing the outermost {...} span).
 */
export function extractJsonObject(text: string): unknown {
  let t = text.trim();
  // Strip ```json ... ``` fences if present.
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error("no JSON object found in model output");
  }
  return JSON.parse(t.slice(start, end + 1));
}
