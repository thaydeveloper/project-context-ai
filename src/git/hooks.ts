import { writeFile, readFile, chmod, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileExists } from "../utils/files.js";

const HOOK_MARKER = "# project-context-ai auto-update";

const HOOK_SCRIPT = `#!/bin/sh
${HOOK_MARKER}
npx project-context-ai update --silent 2>/dev/null &
`;

export async function installHook(rootPath: string): Promise<{ installed: boolean; message: string }> {
  const hooksDir = join(rootPath, ".git", "hooks");

  if (!(await fileExists(join(rootPath, ".git")))) {
    return { installed: false, message: "Not a git repository. Run 'git init' first." };
  }

  await mkdir(hooksDir, { recursive: true });

  const hookPath = join(hooksDir, "post-commit");

  if (await fileExists(hookPath)) {
    const existing = await readFile(hookPath, "utf-8");
    if (existing.includes(HOOK_MARKER)) {
      return { installed: true, message: "Hook already installed." };
    }
    // Append to existing hook
    await writeFile(hookPath, existing + "\n" + HOOK_SCRIPT, "utf-8");
  } else {
    await writeFile(hookPath, HOOK_SCRIPT, "utf-8");
  }

  try {
    await chmod(hookPath, 0o755);
  } catch {
    // chmod may not work on Windows, that's OK
  }

  return { installed: true, message: "Post-commit hook installed successfully." };
}

export async function uninstallHook(rootPath: string): Promise<{ removed: boolean; message: string }> {
  const hookPath = join(rootPath, ".git", "hooks", "post-commit");

  if (!(await fileExists(hookPath))) {
    return { removed: false, message: "No post-commit hook found." };
  }

  const content = await readFile(hookPath, "utf-8");
  if (!content.includes(HOOK_MARKER)) {
    return { removed: false, message: "Hook not managed by project-context-ai." };
  }

  // Remove our part from the hook
  const lines = content.split("\n");
  const filtered: string[] = [];
  let skip = false;

  for (const line of lines) {
    if (line.includes(HOOK_MARKER)) {
      skip = true;
      continue;
    }
    if (skip && line.startsWith("npx project-context-ai")) {
      skip = false;
      continue;
    }
    skip = false;
    filtered.push(line);
  }

  const remaining = filtered.join("\n").trim();
  if (remaining === "#!/bin/sh" || remaining === "") {
    const { unlink } = await import("node:fs/promises");
    await unlink(hookPath);
  } else {
    await writeFile(hookPath, remaining + "\n", "utf-8");
  }

  return { removed: true, message: "Hook removed successfully." };
}
