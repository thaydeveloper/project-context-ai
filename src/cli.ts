#!/usr/bin/env node

import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import { resolve } from "node:path";

import { scanProject } from "./scanner/index.js";
import { loadCache, saveCache, mergeContext } from "./context/store.js";
import { computeFileHashes, getChangedFiles } from "./context/hasher.js";
import { generateAll, GENERATOR_TARGETS } from "./generators/index.js";
import {
  isGitRepo,
  getCurrentCommitHash,
  getChangedFilesSinceCommit,
  getUntrackedFiles,
} from "./git/diff.js";
import { installHook, uninstallHook } from "./git/hooks.js";
import { logger } from "./utils/logger.js";
import type { GeneratorTarget } from "./types.js";

const program = new Command();

program
  .name("project-context-ai")
  .description(
    "Automatically maps your project and generates AI context files for Claude, Cursor, Copilot, Codex, Gemini, and Windsurf"
  )
  .version("1.0.0");

// ─── INIT ──────────────────────────────────────────────────
program
  .command("init")
  .description("Scan the project and generate all AI context files")
  .option("-p, --path <path>", "Project root path", ".")
  .option(
    "-t, --targets <targets>",
    "Comma-separated list of targets (claude,cursor,copilot,codex,gemini,windsurf)",
    ""
  )
  .option("--no-hook", "Skip git hook installation")
  .action(async (opts) => {
    const rootPath = resolve(opts.path);
    const targets = opts.targets
      ? (opts.targets.split(",").map((t: string) => t.trim()) as GeneratorTarget[])
      : undefined;

    logger.heading("project-context-ai — Init");
    logger.dim(`Scanning: ${rootPath}`);
    console.log("");

    const spinner = ora("Scanning project...").start();

    try {
      const { context, fileHashes } = await scanProject(rootPath);
      spinner.succeed(
        `Scanned ${Object.keys(fileHashes).length} files, detected ${context.frameworks.length} frameworks`
      );

      // Save cache
      const commitHash = isGitRepo(rootPath)
        ? getCurrentCommitHash(rootPath)
        : null;
      await saveCache(rootPath, context, fileHashes, commitHash);
      logger.success("Context cache saved to .context-ai/");

      // Generate files
      const genSpinner = ora("Generating AI context files...").start();
      const outputs = await generateAll(rootPath, context, targets);
      genSpinner.succeed(`Generated ${outputs.length} context files`);

      for (const output of outputs) {
        logger.dim(`  → ${output.filePath} (${output.target})`);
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
      logger.success(chalk.bold("Done! AI context files generated."));
      logger.dim(
        "Run `project-context-ai update` or commit to refresh context."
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

      if (!cache || opts.full) {
        // No cache or forced full scan — do a full scan
        if (!silent) {
          const spinner = ora("Full rescan...").start();
          const { context, fileHashes } = await scanProject(rootPath);
          const commitHash = isGitRepo(rootPath)
            ? getCurrentCommitHash(rootPath)
            : null;
          await saveCache(rootPath, context, fileHashes, commitHash);
          const outputs = await generateAll(rootPath, context);
          spinner.succeed(
            `Full rescan complete. Updated ${outputs.length} files.`
          );
        } else {
          const { context, fileHashes } = await scanProject(rootPath);
          const commitHash = isGitRepo(rootPath)
            ? getCurrentCommitHash(rootPath)
            : null;
          await saveCache(rootPath, context, fileHashes, commitHash);
          await generateAll(rootPath, context);
        }
        return;
      }

      // Incremental update
      let changedFiles: string[] = [];

      if (isGitRepo(rootPath) && cache.commitHash) {
        // Use git diff
        changedFiles = getChangedFilesSinceCommit(rootPath, cache.commitHash);
        const untracked = getUntrackedFiles(rootPath);
        changedFiles = [...new Set([...changedFiles, ...untracked])];
      } else {
        // Fallback: hash comparison
        const { dirs, files } = await (
          await import("./utils/files.js")
        ).walkDirectory(rootPath);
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

      // Re-scan with changed files awareness (full re-scan for now, but with cached hashes)
      const { context, fileHashes } = await scanProject(rootPath);
      const commitHash = isGitRepo(rootPath)
        ? getCurrentCommitHash(rootPath)
        : null;

      // Merge file hashes
      const mergedHashes = { ...cache.fileHashes, ...fileHashes };
      await saveCache(rootPath, context, mergedHashes, commitHash);
      const outputs = await generateAll(rootPath, context);

      if (!silent) {
        logger.success(
          `Updated context (${changedFiles.length} changed files, ${outputs.length} files regenerated)`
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
  .description("Regenerate AI context files from cached context")
  .option("-p, --path <path>", "Project root path", ".")
  .option(
    "-t, --targets <targets>",
    "Comma-separated list of targets",
    ""
  )
  .action(async (opts) => {
    const rootPath = resolve(opts.path);
    const targets = opts.targets
      ? (opts.targets.split(",").map((t: string) => t.trim()) as GeneratorTarget[])
      : undefined;

    const cache = await loadCache(rootPath);
    if (!cache) {
      logger.error("No context cache found. Run `project-context-ai init` first.");
      process.exit(1);
    }

    const spinner = ora("Generating...").start();
    const outputs = await generateAll(rootPath, cache.projectContext, targets);
    spinner.succeed(`Generated ${outputs.length} context files`);

    for (const output of outputs) {
      logger.dim(`  → ${output.filePath} (${output.target})`);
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
    if (installed) {
      logger.success(message);
    } else {
      logger.warn(message);
    }
  });

hookCmd
  .command("uninstall")
  .description("Remove the auto-update hook")
  .option("-p, --path <path>", "Project root path", ".")
  .action(async (opts) => {
    const rootPath = resolve(opts.path);
    const { removed, message } = await uninstallHook(rootPath);
    if (removed) {
      logger.success(message);
    } else {
      logger.warn(message);
    }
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
      logger.warn("No context cache found. Run `project-context-ai init` first.");
      return;
    }

    const ctx = cache.projectContext;

    logger.heading("project-context-ai — Status");
    console.log("");
    console.log(`  ${chalk.bold("Project:")} ${ctx.meta.name} (${ctx.meta.type})`);
    console.log(`  ${chalk.bold("Languages:")} ${ctx.meta.languages.join(", ")}`);
    console.log(
      `  ${chalk.bold("Frameworks:")} ${ctx.frameworks.map((f) => f.name).join(", ") || "none"}`
    );
    console.log(
      `  ${chalk.bold("Files tracked:")} ${Object.keys(cache.fileHashes).length}`
    );
    console.log(`  ${chalk.bold("Last updated:")} ${cache.lastUpdated}`);
    console.log(
      `  ${chalk.bold("Commit:")} ${cache.commitHash?.slice(0, 8) || "n/a"}`
    );
    console.log(
      `  ${chalk.bold("Architecture:")} ${ctx.conventions.architecture}`
    );
    console.log("");
  });

program.parse();
