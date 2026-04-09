import { writeFile, mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import type { ProjectContext, GeneratorOutput, GeneratorTarget } from "../types.js";
import { generateClaude } from "./claude.js";
import { generateCursor } from "./cursor.js";
import { generateCopilot } from "./copilot.js";
import { generateCodex } from "./codex.js";
import { generateGemini } from "./gemini.js";
import { generateWindsurf } from "./windsurf.js";

const ALL_GENERATORS: Record<GeneratorTarget, (ctx: ProjectContext) => GeneratorOutput> = {
  claude: generateClaude,
  cursor: generateCursor,
  copilot: generateCopilot,
  codex: generateCodex,
  gemini: generateGemini,
  windsurf: generateWindsurf,
};

export const GENERATOR_TARGETS = Object.keys(ALL_GENERATORS) as GeneratorTarget[];

export async function generateAll(
  rootPath: string,
  ctx: ProjectContext,
  targets?: GeneratorTarget[]
): Promise<GeneratorOutput[]> {
  const selectedTargets = targets || GENERATOR_TARGETS;
  const outputs: GeneratorOutput[] = [];

  for (const target of selectedTargets) {
    const generator = ALL_GENERATORS[target];
    if (!generator) continue;

    const output = generator(ctx);
    const fullPath = join(rootPath, output.filePath);

    // Ensure directory exists (for .github/, .gemini/, etc.)
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, output.content, "utf-8");

    outputs.push(output);
  }

  return outputs;
}

export function generatePreview(
  ctx: ProjectContext,
  target: GeneratorTarget
): string {
  const generator = ALL_GENERATORS[target];
  if (!generator) return `Unknown target: ${target}`;
  return generator(ctx).content;
}
