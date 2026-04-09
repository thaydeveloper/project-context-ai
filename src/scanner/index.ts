import { join } from "node:path";
import type {
  ProjectContext,
  ProjectMeta,
  ProjectType,
  ScanResult,
} from "../types.js";
import { readJsonFile } from "../utils/files.js";
import { scanStructure } from "./structure.js";
import { scanDependencies } from "./dependencies.js";
import { detectFrameworks } from "./frameworks.js";
import { detectConventions } from "./conventions.js";
import { computeFileHashes } from "../context/hasher.js";

interface PackageJson {
  name?: string;
  version?: string;
  description?: string;
  scripts?: Record<string, string>;
}

export async function scanProject(
  rootPath: string,
  filesToScan?: string[]
): Promise<ScanResult> {
  // 1. Scan directory structure
  const { directories, keyFiles, allFiles } = await scanStructure(rootPath);

  const targetFiles = filesToScan || allFiles;

  // 2. Scan dependencies
  const dependencies = await scanDependencies(rootPath, allFiles);
  const allDeps = [...dependencies.runtime, ...dependencies.dev];

  // 3. Detect frameworks
  const frameworks = detectFrameworks(allDeps, allFiles);

  // 4. Detect conventions
  const conventions = detectConventions(allFiles, frameworks, allDeps);

  // 5. Read scripts
  const pkgJson = await readJsonFile<PackageJson>(join(rootPath, "package.json"));
  const scripts = pkgJson?.scripts || {};

  // 6. Detect project meta
  const meta = detectProjectMeta(rootPath, pkgJson, allFiles, frameworks);

  // 7. Detect entry points
  const entryPoints = detectEntryPoints(allFiles, frameworks);

  // 8. Compute file hashes
  const fileHashes = await computeFileHashes(rootPath, targetFiles);

  const context: ProjectContext = {
    meta,
    structure: directories,
    dependencies,
    frameworks,
    scripts,
    conventions,
    entryPoints,
    keyFiles,
  };

  return { context, fileHashes };
}

function detectProjectMeta(
  rootPath: string,
  pkgJson: PackageJson | null,
  allFiles: string[],
  frameworks: any[]
): ProjectMeta {
  const name = pkgJson?.name || rootPath.split(/[/\\]/).pop() || "unknown";
  const version = pkgJson?.version || "0.0.0";
  const description = pkgJson?.description || "";

  const languages = detectLanguages(allFiles);
  const type = detectProjectType(allFiles, frameworks);

  return { name, version, description, languages, type, rootPath };
}

function detectLanguages(files: string[]): string[] {
  const extMap: Record<string, string> = {
    ts: "TypeScript", tsx: "TypeScript",
    js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript",
    py: "Python",
    go: "Go",
    rs: "Rust",
    java: "Java",
    kt: "Kotlin",
    rb: "Ruby",
    php: "PHP",
    cs: "C#",
    cpp: "C++", cc: "C++",
    c: "C",
    swift: "Swift",
    dart: "Dart",
    ex: "Elixir", exs: "Elixir",
    lua: "Lua",
    zig: "Zig",
  };

  const langCounts: Record<string, number> = {};
  for (const file of files) {
    const ext = file.split(".").pop()?.toLowerCase() || "";
    const lang = extMap[ext];
    if (lang) {
      langCounts[lang] = (langCounts[lang] || 0) + 1;
    }
  }

  return Object.entries(langCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([lang]) => lang);
}

function detectProjectType(
  files: string[],
  frameworks: any[]
): ProjectType {
  const fwNames = frameworks.map((f: any) => f.name);
  const hasPackages = files.some((f) => f.startsWith("packages/"));
  const hasApps = files.some((f) => f.startsWith("apps/"));
  const hasApi = files.some((f) => f.includes("api/")) || fwNames.some((n: string) => ["Express", "Fastify", "NestJS", "Hono", "Koa"].includes(n));
  const hasFrontend = fwNames.some((n: string) => ["React", "Vue.js", "Angular", "Svelte"].includes(n));
  const hasFullstack = fwNames.some((n: string) => ["Next.js", "Nuxt", "Remix", "SvelteKit"].includes(n));
  const hasBin = files.some((f) => f.includes("bin/") || f.includes("cli"));

  if (hasPackages || hasApps) return "monorepo";
  if (hasFullstack) return "fullstack";
  if (hasFrontend && hasApi) return "fullstack";
  if (hasFrontend) return "web-app";
  if (hasApi) return "api";
  if (hasBin) return "cli";
  if (files.some((f) => f.includes("index.d.ts") || f.includes("lib/"))) return "library";

  return "unknown";
}

function detectEntryPoints(files: string[], frameworks: any[]): string[] {
  const entries: string[] = [];
  const fwNames = frameworks.map((f: any) => f.name);

  const commonEntries = [
    "src/index.ts", "src/index.tsx", "src/index.js",
    "src/main.ts", "src/main.tsx", "src/main.js",
    "src/app.ts", "src/app.tsx", "src/app.js",
    "src/server.ts", "src/server.js",
    "app/layout.tsx", "app/layout.ts",
    "app/page.tsx", "app/page.ts",
    "pages/_app.tsx", "pages/_app.ts",
    "pages/index.tsx", "pages/index.ts",
    "main.py", "app.py", "manage.py",
    "main.go", "cmd/main.go",
    "src/main.rs", "src/lib.rs",
  ];

  for (const entry of commonEntries) {
    if (files.includes(entry)) entries.push(entry);
  }

  return entries;
}
