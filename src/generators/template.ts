import type { ProjectContext } from "../types.js";

export function buildProjectOverview(ctx: ProjectContext): string {
  const lines: string[] = [];

  lines.push(`# ${ctx.meta.name}`);
  if (ctx.meta.description) lines.push(`\n${ctx.meta.description}`);
  lines.push("");

  // Tech stack summary
  lines.push("## Tech Stack");
  lines.push("");
  lines.push(`- **Type:** ${ctx.meta.type}`);
  lines.push(`- **Language(s):** ${ctx.meta.languages.join(", ")}`);

  if (ctx.dependencies.packageManager !== "unknown") {
    lines.push(`- **Package Manager:** ${ctx.dependencies.packageManager}`);
  }

  const categories = groupFrameworksByCategory(ctx);
  for (const [category, fws] of Object.entries(categories)) {
    const label = capitalize(category);
    const names = fws.map((f) => `${f.name} (${f.version})`).join(", ");
    lines.push(`- **${label}:** ${names}`);
  }

  if (ctx.conventions.styling !== "CSS") {
    lines.push(`- **Styling:** ${ctx.conventions.styling}`);
  }
  if (ctx.conventions.stateManagement !== "None detected") {
    lines.push(`- **State:** ${ctx.conventions.stateManagement}`);
  }
  if (ctx.conventions.api) {
    lines.push(`- **API Pattern:** ${ctx.conventions.api}`);
  }
  if (ctx.conventions.testing !== "No testing framework detected") {
    lines.push(`- **Testing:** ${ctx.conventions.testing}`);
  }

  lines.push("");

  return lines.join("\n");
}

export function buildStructureSection(ctx: ProjectContext): string {
  const lines: string[] = [];

  lines.push("## Project Structure");
  lines.push("");
  lines.push("```");

  // Group by top-level directory
  const topLevel = ctx.structure.filter((d) => !d.path.includes("/"));
  const nested = ctx.structure.filter((d) => d.path.includes("/"));

  for (const dir of topLevel) {
    lines.push(`${dir.path}/  — ${dir.description} (${dir.fileCount} files)`);
    const children = nested.filter(
      (d) => d.path.startsWith(dir.path + "/") && d.path.split("/").length === 2
    );
    for (const child of children) {
      const childName = child.path.split("/").pop();
      lines.push(`  ${childName}/  — ${child.description} (${child.fileCount} files)`);
    }
  }

  lines.push("```");
  lines.push("");

  return lines.join("\n");
}

export function buildKeyFilesSection(ctx: ProjectContext): string {
  const lines: string[] = [];

  if (ctx.keyFiles.length > 0) {
    lines.push("## Key Files");
    lines.push("");
    for (const kf of ctx.keyFiles) {
      lines.push(`- \`${kf.path}\` — ${kf.role}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function buildEntryPointsSection(ctx: ProjectContext): string {
  const lines: string[] = [];

  if (ctx.entryPoints.length > 0) {
    lines.push("## Entry Points");
    lines.push("");
    for (const ep of ctx.entryPoints) {
      lines.push(`- \`${ep}\``);
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function buildScriptsSection(ctx: ProjectContext): string {
  const lines: string[] = [];

  if (Object.keys(ctx.scripts).length > 0) {
    lines.push("## Available Scripts");
    lines.push("");
    for (const [name, cmd] of Object.entries(ctx.scripts)) {
      lines.push(`- \`${ctx.dependencies.packageManager} run ${name}\` — \`${cmd}\``);
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function buildDependenciesSection(ctx: ProjectContext): string {
  const lines: string[] = [];

  const importantDeps = ctx.dependencies.runtime.filter((d) => d.purpose);
  if (importantDeps.length > 0) {
    lines.push("## Key Dependencies");
    lines.push("");
    for (const dep of importantDeps) {
      lines.push(`- **${dep.name}** (${dep.version}) — ${dep.purpose}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function buildArchitectureSection(ctx: ProjectContext): string {
  const lines: string[] = [];

  lines.push("## Architecture");
  lines.push("");
  lines.push(`- **Pattern:** ${ctx.conventions.architecture}`);
  if (ctx.conventions.api) {
    lines.push(`- **API:** ${ctx.conventions.api}`);
  }
  lines.push("");

  return lines.join("\n");
}

function groupFrameworksByCategory(
  ctx: ProjectContext
): Record<string, typeof ctx.frameworks> {
  const groups: Record<string, typeof ctx.frameworks> = {};
  for (const fw of ctx.frameworks) {
    if (!groups[fw.category]) groups[fw.category] = [];
    groups[fw.category].push(fw);
  }
  return groups;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
