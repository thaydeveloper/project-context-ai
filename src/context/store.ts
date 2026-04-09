import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ContextCache, GeneratorTarget, ProjectContext } from "../types.js";
import { fileExists } from "../utils/files.js";

const CONTEXT_DIR = ".context-ai";
const CACHE_FILE = "context-cache.json";
const CURRENT_VERSION = "1.0.0";

export function getContextDir(rootPath: string): string {
  return join(rootPath, CONTEXT_DIR);
}

export async function ensureContextDir(rootPath: string): Promise<string> {
  const dir = getContextDir(rootPath);
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function loadCache(rootPath: string): Promise<ContextCache | null> {
  const cachePath = join(getContextDir(rootPath), CACHE_FILE);
  if (!(await fileExists(cachePath))) return null;

  try {
    const raw = await readFile(cachePath, "utf-8");
    const cache = JSON.parse(raw) as ContextCache;
    if (cache.version !== CURRENT_VERSION) return null;
    return cache;
  } catch {
    return null;
  }
}

export async function saveCache(
  rootPath: string,
  context: ProjectContext,
  fileHashes: Record<string, string>,
  commitHash: string | null,
  target: GeneratorTarget | null = null
): Promise<void> {
  const dir = await ensureContextDir(rootPath);

  const cache: ContextCache = {
    version: CURRENT_VERSION,
    lastUpdated: new Date().toISOString(),
    commitHash,
    target,
    projectContext: context,
    fileHashes,
  };

  await writeFile(
    join(dir, CACHE_FILE),
    JSON.stringify(cache, null, 2),
    "utf-8"
  );
}

export function mergeContext(
  existing: ProjectContext,
  partial: ProjectContext
): ProjectContext {
  return {
    meta: { ...existing.meta, ...partial.meta },
    structure: mergeByPath(existing.structure, partial.structure),
    dependencies: partial.dependencies,
    frameworks: partial.frameworks,
    scripts: { ...existing.scripts, ...partial.scripts },
    conventions: { ...existing.conventions, ...partial.conventions },
    entryPoints: [...new Set([...existing.entryPoints, ...partial.entryPoints])],
    keyFiles: mergeByPath(existing.keyFiles, partial.keyFiles),
  };
}

function mergeByPath<T extends { path: string }>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of existing) map.set(item.path, item);
  for (const item of incoming) map.set(item.path, item);
  return Array.from(map.values());
}
