#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import { resolve } from "node:path";
import { createInterface } from "node:readline";

import { scanProject } from "./scanner/index.js";
import { loadCache, saveCache } from "./context/store.js";
import { computeFileHashes, getChangedFiles } from "./context/hasher.js";
import { generateAll, GENERATOR_TARGETS } from "./generators/index.js";
import {
  isGitRepo,
  getCurrentCommitHash,
  getChangedFilesSinceCommit,
  getUntrackedFiles,
} from "./git/diff.js";
import { installHook, uninstallHook } from "./git/hooks.js";
import { detectIDE, getTargetLabel } from "./detect-ide.js";
import { logger } from "./utils/logger.js";
import type { GeneratorTarget } from "./types.js";

const program = new Command();

program
  .name("project-context-ai")
  .description(
    "Automatically maps your project and generates AI context files for Claude, Cursor, Copilot, Codex, Gemini, and Windsurf"
  )
  .version("1.0.0");

// ─── Resolve target: flag > cache > auto-detect > prompt ───
async function resolveTarget(
  rootPath: string,
  flagTarget?: string,
  silent = false
): Promise<GeneratorTarget[]> {
  // 1. Explicit flag (--target claude or --all)
  if (flagTarget === "all") return [...GENERATOR_TARGETS];
  if (flagTarget) return [flagTarget as GeneratorTarget];

  // 2. Cached preference from previous init
  const cache = await loadCache(rootPath);
  if (cache?.target) return [cache.target];

  // 3. Auto-detect IDE from environment
  const detected = await detectIDE(rootPath);
  if (detected) {
    if (!silent) {
      logger.info(`Auto-detected: ${chalk.bold(getTargetLabel(detected.target))} (${detected.source})`);
    }
    return [detected.target];
  }

  // 4. Interactive prompt
  if (silent) return [GENERATOR_TARGETS[0]]; // default to claude in silent mode

  return [await promptTarget()];
}

async function promptTarget(): Promise<GeneratorTarget> {
  console.log("");
  console.log(chalk.bold("  Which AI/IDE are you using?"));
  console.log("");

  const options: { key: string; target: GeneratorTarget; label: string }[] = [
    { key: "1", target: "claude", label: "Claude Code       → CLAUDE.md" },
    { key: "2", target: "cursor", label: "Cursor             → .cursorrules" },
    { key: "3", target: "copilot", label: "GitHub Copilot     → .github/copilot-instructions.md" },
    { key: "4", target: "codex", label: "OpenAI Codex       → AGENTS.md" },
    { key: "5", target: "gemini", label: "Google Gemini      → .gemini/STYLE_GUIDE.md" },
    { key: "6", target: "windsurf", label: "Windsurf           → .windsurfrules" },
  ];

  for (const opt of options) {
    console.log(`  ${chalk.cyan(opt.key)}) ${opt.label}`);
  }
  console.log("");

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise<string>((resolve) => {
    rl.question(chalk.bold("  Choose (1-6): "), (ans) => {
      rl.close();
      resolve(ans.trim());
    });
  });

  const selected = options.find((o) => o.key === answer || o.target === answer.toLowerCase());
  if (!selected) {
    logger.warn("Invalid selection. Defaulting to Claude.");
    return "claude";
  }

  return selected.target;
}

// ─── INIT ──────────────────────────────────────────────────
program
  .command("init")
  .description("Scan the project and generate the AI context file")
  .option("-p, --path <path>", "Project root path", ".")
  .option(
    "-t, --target <target>",
    "Target AI/IDE (claude, cursor, copilot, codex, gemini, windsurf, all)"
  )
  .option("--all", "Generate for all AI/IDEs")
  .option("--no-hook", "Skip git hook installation")
  .action(async (opts) => {
    const rootPath = resolve(opts.path);
    const flagTarget = opts.all ? "all" : opts.target;

    logger.heading("project-context-ai — Init");
    logger.dim(`Scanning: ${rootPath}`);
    console.log("");

    // Resolve target before scanning (may prompt user)
    const targets = await resolveTarget(rootPath, flagTarget);

    const spinner = ora("Scanning project...").start();

    try {
      const { context, fileHashes } = await scanProject(rootPath);
      spinner.succeed(
        `Scanned ${Object.keys(fileHashes).length} files, detected ${context.frameworks.length} frameworks`
      );

      // Save cache with target preference
      const commitHash = isGitRepo(rootPath)
        ? getCurrentCommitHash(rootPath)
        : null;
      const savedTarget = targets.length === 1 ? targets[0] : null;
      await saveCache(rootPath, context, fileHashes, commitHash, savedTarget);
      logger.success("Context cache saved to .context-ai/");

      // Generate only for selected target(s)
      const genSpinner = ora("Generating AI context file...").start();
      const outputs = await generateAll(rootPath, context, targets);
      genSpinner.succeed(
        outputs.length === 1
          ? `Generated ${getTargetLabel(outputs[0].target)}`
          : `Generated ${outputs.length} context files`
      );

      for (const output of outputs) {
        logger.dim(`  → ${output.filePath}`);
      }

      // Install git hook
      if (opts.hook !== false && isGitRepo(rootPath)) {
        const { installed, message } = await installHook(rootPath);
        if (installed) {
          logger.success(`Git hook: ${message}`);
        } else {
          logger.warn(`Git hook: ${message}`);
        }
      }

      console.log("");
      logger.success(chalk.bold("Done!"));
      logger.dim(
        "Run `pca update` or commit to refresh context."
      );
    } catch (err: any) {
      spinner.fail("Scan failed");
      logger.error(err.message);
      process.exit(1);
    }
  });

// ─── UPDATE ────────────────────────────────────────────────
program
  .command("update")
  .description("Incrementally update context based on changes")
  .option("-p, --path <path>", "Project root path", ".")
  .option("--silent", "Suppress output (for git hooks)")
  .option("--full", "Force a full rescan instead of incremental")
  .action(async (opts) => {
    const rootPath = resolve(opts.path);
    const silent = opts.silent;

    if (!silent) {
      logger.heading("project-context-ai — Update");
    }

    try {
      const cache = await loadCache(rootPath);

      // Resolve target from cache or auto-detect
      const targets = cache?.target ? [cache.target] : await resolveTarget(rootPath, undefined, silent);
      const savedTarget = targets.length === 1 ? targets[0] : null;

      if (!cache || opts.full) {
        if (!silent) {
          const spinner = ora("Full rescan...").start();
          const { context, fileHashes } = await scanProject(rootPath);
          const commitHash = isGitRepo(rootPath) ? getCurrentCommitHash(rootPath) : null;
          await saveCache(rootPath, context, fileHashes, commitHash, savedTarget);
          const outputs = await generateAll(rootPath, context, targets);
          spinner.succeed(`Full rescan complete. Updated ${outputs.map((o) => o.filePath).join(", ")}`);
        } else {
          const { context, fileHashes } = await scanProject(rootPath);
          const commitHash = isGitRepo(rootPath) ? getCurrentCommitHash(rootPath) : null;
          await saveCache(rootPath, context, fileHashes, commitHash, savedTarget);
          await generateAll(rootPath, context, targets);
        }
        return;
      }

      // Incremental update
      let changedFiles: string[] = [];

      if (isGitRepo(rootPath) && cache.commitHash) {
        changedFiles = getChangedFilesSinceCommit(rootPath, cache.commitHash);
        const untracked = getUntrackedFiles(rootPath);
        changedFiles = [...new Set([...changedFiles, ...untracked])];
      } else {
        const { walkDirectory } = await import("./utils/files.js");
        const { files } = await walkDirectory(rootPath);
        const newHashes = await computeFileHashes(rootPath, files);
        const diff = getChangedFiles(cache.fileHashes, newHashes);
        changedFiles = [...diff.added, ...diff.modified];
      }

      if (changedFiles.length === 0) {
        if (!silent) logger.success("No changes detected. Context is up to date.");
        return;
      }

      if (!silent) {
        logger.info(`${changedFiles.length} files changed. Updating...`);
      }

      const { context, fileHashes } = await scanProject(rootPath);
      const commitHash = isGitRepo(rootPath) ? getCurrentCommitHash(rootPath) : null;
      const mergedHashes = { ...cache.fileHashes, ...fileHashes };
      await saveCache(rootPath, context, mergedHashes, commitHash, savedTarget);
      const outputs = await generateAll(rootPath, context, targets);

      if (!silent) {
        logger.success(
          `Updated ${outputs.map((o) => o.filePath).join(", ")} (${changedFiles.length} files changed)`
        );
      }
    } catch (err: any) {
      if (!silent) {
        logger.error(`Update failed: ${err.message}`);
      }
      process.exit(1);
    }
  });

// ─── GENERATE ──────────────────────────────────────────────
program
  .command("generate")
  .description("Regenerate AI context file from cached context")
  .option("-p, --path <path>", "Project root path", ".")
  .option("-t, --target <target>", "Target AI/IDE (claude, cursor, copilot, codex, gemini, windsurf, all)")
  .option("--all", "Generate for all AI/IDEs")
  .action(async (opts) => {
    const rootPath = resolve(opts.path);

    const cache = await loadCache(rootPath);
    if (!cache) {
      logger.error("No context cache found. Run `pca init` first.");
      process.exit(1);
    }

    const flagTarget = opts.all ? "all" : opts.target;
    const targets = flagTarget
      ? (flagTarget === "all" ? [...GENERATOR_TARGETS] : [flagTarget as GeneratorTarget])
      : cache.target
        ? [cache.target]
        : await resolveTarget(rootPath);

    const spinner = ora("Generating...").start();
    const outputs = await generateAll(rootPath, cache.projectContext, targets);
    spinner.succeed(
      outputs.length === 1
        ? `Generated ${outputs[0].filePath}`
        : `Generated ${outputs.length} context files`
    );

    for (const output of outputs) {
      logger.dim(`  → ${output.filePath}`);
    }
  });

// ─── HOOK ──────────────────────────────────────────────────
const hookCmd = program
  .command("hook")
  .description("Manage git hooks for auto-update");

hookCmd
  .command("install")
  .description("Install post-commit hook for auto-update")
  .option("-p, --path <path>", "Project root path", ".")
  .action(async (opts) => {
    const rootPath = resolve(opts.path);
    const { installed, message } = await installHook(rootPath);
    if (installed) logger.success(message);
    else logger.warn(message);
  });

hookCmd
  .command("uninstall")
  .description("Remove the auto-update hook")
  .option("-p, --path <path>", "Project root path", ".")
  .action(async (opts) => {
    const rootPath = resolve(opts.path);
    const { removed, message } = await uninstallHook(rootPath);
    if (removed) logger.success(message);
    else logger.warn(message);
  });

// ─── STATUS ────────────────────────────────────────────────
program
  .command("status")
  .description("Show current context status")
  .option("-p, --path <path>", "Project root path", ".")
  .action(async (opts) => {
    const rootPath = resolve(opts.path);
    const cache = await loadCache(rootPath);

    if (!cache) {
      logger.warn("No context cache found. Run `pca init` first.");
      return;
    }

    const ctx = cache.projectContext;

    logger.heading("project-context-ai — Status");
    console.log("");
    console.log(`  ${chalk.bold("Project:")}       ${ctx.meta.name} (${ctx.meta.type})`);
    console.log(`  ${chalk.bold("Languages:")}     ${ctx.meta.languages.join(", ")}`);
    console.log(`  ${chalk.bold("Frameworks:")}    ${ctx.frameworks.map((f) => f.name).join(", ") || "none"}`);
    console.log(`  ${chalk.bold("Target:")}        ${cache.target ? getTargetLabel(cache.target) : "all"}`);
    console.log(`  ${chalk.bold("Files tracked:")} ${Object.keys(cache.fileHashes).length}`);
    console.log(`  ${chalk.bold("Last updated:")}  ${cache.lastUpdated}`);
    console.log(`  ${chalk.bold("Commit:")}        ${cache.commitHash?.slice(0, 8) || "n/a"}`);
    console.log(`  ${chalk.bold("Architecture:")}  ${ctx.conventions.architecture}`);
    console.log("");
  });

// ─── SWITCH ────────────────────────────────────────────────
program
  .command("switch")
  .description("Switch to a different AI/IDE target")
  .argument("[target]", "Target (claude, cursor, copilot, codex, gemini, windsurf)")
  .option("-p, --path <path>", "Project root path", ".")
  .action(async (target, opts) => {
    const rootPath = resolve(opts.path);
    const cache = await loadCache(rootPath);

    if (!cache) {
      logger.error("No context cache found. Run `pca init` first.");
      process.exit(1);
    }

    const newTarget: GeneratorTarget = target
      ? (target as GeneratorTarget)
      : await promptTarget();

    if (!GENERATOR_TARGETS.includes(newTarget)) {
      logger.error(`Invalid target: ${newTarget}. Options: ${GENERATOR_TARGETS.join(", ")}`);
      process.exit(1);
    }

    // Save new preference
    await saveCache(
      rootPath,
      cache.projectContext,
      cache.fileHashes,
      cache.commitHash,
      newTarget
    );

    // Regenerate for new target
    const outputs = await generateAll(rootPath, cache.projectContext, [newTarget]);
    logger.success(`Switched to ${getTargetLabel(newTarget)}`);
    logger.dim(`  → ${outputs[0].filePath}`);
  });

program.parse();
