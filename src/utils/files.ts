import { readdir, stat, readFile } from "node:fs/promises";
import { join, relative } from "node:path";

const IGNORE_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  "out",
  ".next",
  ".nuxt",
  ".output",
  ".vercel",
  ".netlify",
  ".turbo",
  ".cache",
  ".parcel-cache",
  "coverage",
  "__pycache__",
  ".pytest_cache",
  "venv",
  ".venv",
  "env",
  ".env",
  "target",
  "vendor",
  ".context-ai",
  ".idea",
  ".vscode",
  ".DS_Store",
]);

const IGNORE_FILES = new Set([
  ".DS_Store",
  "Thumbs.db",
  ".env",
  ".env.local",
  ".env.production",
]);

export async function walkDirectory(
  rootPath: string,
  options: { maxDepth?: number; maxFiles?: number } = {}
): Promise<{ dirs: string[]; files: string[] }> {
  const { maxDepth = 10, maxFiles = 5000 } = options;
  const dirs: string[] = [];
  const files: string[] = [];

  async function walk(dir: string, depth: number): Promise<void> {
    if (depth > maxDepth || files.length >= maxFiles) return;

    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (files.length >= maxFiles) break;

      const fullPath = join(dir, entry.name);
      const relPath = relative(rootPath, fullPath).replace(/\\/g, "/");

      if (entry.isDirectory()) {
        if (IGNORE_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
        dirs.push(relPath);
        await walk(fullPath, depth + 1);
      } else if (entry.isFile()) {
        if (IGNORE_FILES.has(entry.name)) continue;
        files.push(relPath);
      }
    }
  }

  await walk(rootPath, 0);
  return { dirs: dirs.sort(), files: files.sort() };
}

export async function readJsonFile<T>(filePath: string): Promise<T | null> {
  try {
    const content = await readFile(filePath, "utf-8");
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}

export async function readTextFile(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, "utf-8");
  } catch {
    return null;
  }
}

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

export function countFilesByExtension(
  files: string[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const file of files) {
    const ext = file.split(".").pop() || "other";
    counts[ext] = (counts[ext] || 0) + 1;
  }
  return counts;
}
