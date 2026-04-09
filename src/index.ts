export { scanProject } from "./scanner/index.js";
export { loadCache, saveCache, mergeContext } from "./context/store.js";
export { computeFileHashes, getChangedFiles } from "./context/hasher.js";
export { generateAll, generatePreview, GENERATOR_TARGETS } from "./generators/index.js";
export { isGitRepo, getCurrentCommitHash, getChangedFilesSinceCommit } from "./git/diff.js";
export { installHook, uninstallHook } from "./git/hooks.js";
export { detectIDE, getTargetLabel } from "./detect-ide.js";
export type * from "./types.js";
