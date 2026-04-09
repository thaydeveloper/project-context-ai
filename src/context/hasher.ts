import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function computeFileHashes(
  rootPath: string,
  files: string[]
): Promise<Record<string, string>> {
  const hashes: Record<string, string> = {};

  const batchSize = 50;
  for (let i = 0; i < files.length; i += batchSize) {
    const batch = files.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async (file) => {
        try {
          const content = await readFile(join(rootPath, file));
          const hash = createHash("sha256").update(content).digest("hex").slice(0, 16);
          return { file, hash };
        } catch {
          return { file, hash: "unreadable" };
        }
      })
    );

    for (const { file, hash } of results) {
      hashes[file] = hash;
    }
  }

  return hashes;
}

export function getChangedFiles(
  oldHashes: Record<string, string>,
  newHashes: Record<string, string>
): { added: string[]; modified: string[]; removed: string[] } {
  const added: string[] = [];
  const modified: string[] = [];
  const removed: string[] = [];

  for (const [file, hash] of Object.entries(newHashes)) {
    if (!(file in oldHashes)) {
      added.push(file);
    } else if (oldHashes[file] !== hash) {
      modified.push(file);
    }
  }

  for (const file of Object.keys(oldHashes)) {
    if (!(file in newHashes)) {
      removed.push(file);
    }
  }

  return { added, modified, removed };
}
