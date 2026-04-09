import { execSync } from "node:child_process";

export function isGitRepo(rootPath: string): boolean {
  try {
    execSync("git rev-parse --is-inside-work-tree", {
      cwd: rootPath,
      stdio: "pipe",
    });
    return true;
  } catch {
    return false;
  }
}

export function getCurrentCommitHash(rootPath: string): string | null {
  try {
    return execSync("git rev-parse HEAD", {
      cwd: rootPath,
      encoding: "utf-8",
      stdio: "pipe",
    }).trim();
  } catch {
    return null;
  }
}

export function getChangedFilesSinceCommit(
  rootPath: string,
  commitHash: string
): string[] {
  try {
    const output = execSync(
      `git diff --name-only ${commitHash} HEAD`,
      { cwd: rootPath, encoding: "utf-8", stdio: "pipe" }
    );

    return output
      .trim()
      .split("\n")
      .filter((f) => f.length > 0)
      .map((f) => f.replace(/\\/g, "/"));
  } catch {
    return [];
  }
}

export function getUntrackedFiles(rootPath: string): string[] {
  try {
    const output = execSync("git ls-files --others --exclude-standard", {
      cwd: rootPath,
      encoding: "utf-8",
      stdio: "pipe",
    });

    return output
      .trim()
      .split("\n")
      .filter((f) => f.length > 0)
      .map((f) => f.replace(/\\/g, "/"));
  } catch {
    return [];
  }
}

export function getStagedFiles(rootPath: string): string[] {
  try {
    const output = execSync("git diff --cached --name-only", {
      cwd: rootPath,
      encoding: "utf-8",
      stdio: "pipe",
    });

    return output
      .trim()
      .split("\n")
      .filter((f) => f.length > 0)
      .map((f) => f.replace(/\\/g, "/"));
  } catch {
    return [];
  }
}
