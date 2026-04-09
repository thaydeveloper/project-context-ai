import type { ConventionInfo, FrameworkInfo, DependencyEntry } from "../types.js";

export function detectConventions(
  allFiles: string[],
  frameworks: FrameworkInfo[],
  allDeps: DependencyEntry[]
): ConventionInfo {
  return {
    language: detectLanguage(allFiles),
    styling: detectStyling(frameworks, allDeps),
    testing: detectTesting(frameworks),
    stateManagement: detectStateManagement(frameworks),
    api: detectApiPattern(frameworks, allFiles, allDeps),
    architecture: detectArchitecture(allFiles, frameworks),
  };
}

function detectLanguage(files: string[]): string {
  const extCounts: Record<string, number> = {};
  for (const file of files) {
    const ext = file.split(".").pop()?.toLowerCase() || "";
    extCounts[ext] = (extCounts[ext] || 0) + 1;
  }

  const langs: string[] = [];

  if ((extCounts["ts"] || 0) + (extCounts["tsx"] || 0) > 0) langs.push("TypeScript");
  else if ((extCounts["js"] || 0) + (extCounts["jsx"] || 0) > 0) langs.push("JavaScript");
  if (extCounts["py"]) langs.push("Python");
  if (extCounts["go"]) langs.push("Go");
  if (extCounts["rs"]) langs.push("Rust");
  if (extCounts["java"]) langs.push("Java");
  if (extCounts["kt"]) langs.push("Kotlin");
  if (extCounts["rb"]) langs.push("Ruby");
  if (extCounts["php"]) langs.push("PHP");
  if (extCounts["cs"]) langs.push("C#");
  if (extCounts["cpp"] || extCounts["cc"]) langs.push("C++");
  if (extCounts["c"] || extCounts["h"]) langs.push("C");
  if (extCounts["swift"]) langs.push("Swift");
  if (extCounts["dart"]) langs.push("Dart");
  if (extCounts["ex"] || extCounts["exs"]) langs.push("Elixir");
  if (extCounts["lua"]) langs.push("Lua");
  if (extCounts["zig"]) langs.push("Zig");

  return langs.join(", ") || "Unknown";
}

function detectStyling(frameworks: FrameworkInfo[], deps: DependencyEntry[]): string {
  const styles: string[] = [];
  const fwNames = frameworks.map((f) => f.name);
  const depNames = deps.map((d) => d.name);

  if (fwNames.includes("Tailwind CSS")) styles.push("Tailwind CSS");
  if (fwNames.includes("Styled Components")) styles.push("Styled Components");
  if (fwNames.includes("Emotion")) styles.push("Emotion");
  if (fwNames.includes("Sass")) styles.push("Sass/SCSS");
  if (fwNames.includes("Shadcn/UI")) styles.push("shadcn/ui");
  if (depNames.includes("@radix-ui/react-dialog") || depNames.some(d => d.startsWith("@radix-ui/"))) styles.push("Radix UI");
  if (depNames.includes("@mui/material")) styles.push("Material UI");
  if (depNames.includes("@chakra-ui/react")) styles.push("Chakra UI");
  if (depNames.includes("antd")) styles.push("Ant Design");

  return styles.join(" + ") || "CSS";
}

function detectTesting(frameworks: FrameworkInfo[]): string {
  const testing = frameworks
    .filter((f) => f.category === "testing")
    .map((f) => f.name);
  return testing.join(" + ") || "No testing framework detected";
}

function detectStateManagement(frameworks: FrameworkInfo[]): string {
  const state = frameworks
    .filter((f) => f.category === "state")
    .map((f) => f.name);
  return state.join(" + ") || "None detected";
}

function detectApiPattern(
  frameworks: FrameworkInfo[],
  files: string[],
  deps: DependencyEntry[]
): string {
  const depNames = deps.map((d) => d.name);
  const patterns: string[] = [];

  if (depNames.includes("@trpc/server")) patterns.push("tRPC");
  if (depNames.includes("graphql") || depNames.includes("@apollo/server")) patterns.push("GraphQL");
  if (files.some((f) => f.includes("api/") || f.includes("routes/"))) patterns.push("REST");
  if (depNames.includes("grpc") || depNames.includes("@grpc/grpc-js")) patterns.push("gRPC");

  return patterns.join(" + ") || "REST";
}

function detectArchitecture(files: string[], frameworks: FrameworkInfo[]): string {
  const hasSrc = files.some((f) => f.startsWith("src/"));
  const hasApp = files.some((f) => f.startsWith("app/"));
  const hasPages = files.some((f) => f.startsWith("pages/"));
  const hasPackages = files.some((f) => f.startsWith("packages/"));
  const hasApps = files.some((f) => f.startsWith("apps/"));
  const hasDomain = files.some((f) => f.includes("domain/"));
  const hasControllers = files.some((f) => f.includes("controllers/"));
  const hasServices = files.some((f) => f.includes("services/"));
  const hasRepositories = files.some((f) => f.includes("repositories/"));
  const fwNames = frameworks.map((f) => f.name);

  if (hasPackages || hasApps) return "Monorepo";
  if (hasDomain && hasRepositories) return "Clean Architecture / DDD";
  if (hasControllers && hasServices && hasRepositories) return "Layered Architecture (Controllers → Services → Repositories)";
  if (hasControllers && hasServices) return "MVC / Service Layer";
  if (fwNames.includes("Next.js") && hasApp) return "Next.js App Router";
  if (fwNames.includes("Next.js") && hasPages) return "Next.js Pages Router";
  if (fwNames.includes("NestJS")) return "NestJS Modular Architecture";
  if (hasSrc) return "Standard src/ layout";

  return "Flat structure";
}
