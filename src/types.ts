export interface ProjectContext {
  meta: ProjectMeta;
  structure: DirectoryEntry[];
  dependencies: DependencyInfo;
  frameworks: FrameworkInfo[];
  scripts: Record<string, string>;
  conventions: ConventionInfo;
  entryPoints: string[];
  keyFiles: KeyFile[];
}

export interface ProjectMeta {
  name: string;
  version: string;
  description: string;
  languages: string[];
  type: ProjectType;
  rootPath: string;
}

export type ProjectType =
  | "web-app"
  | "api"
  | "library"
  | "cli"
  | "monorepo"
  | "mobile"
  | "desktop"
  | "fullstack"
  | "unknown";

export interface DirectoryEntry {
  path: string;
  description: string;
  fileCount: number;
}

export interface DependencyInfo {
  runtime: DependencyEntry[];
  dev: DependencyEntry[];
  packageManager: string;
  lockFile: string | null;
}

export interface DependencyEntry {
  name: string;
  version: string;
  purpose?: string;
}

export interface FrameworkInfo {
  name: string;
  version: string;
  category: FrameworkCategory;
}

export type FrameworkCategory =
  | "frontend"
  | "backend"
  | "testing"
  | "build"
  | "styling"
  | "orm"
  | "state"
  | "auth"
  | "docs"
  | "linting"
  | "other";

export interface ConventionInfo {
  language: string;
  styling: string;
  testing: string;
  stateManagement: string;
  api: string;
  architecture: string;
}

export interface KeyFile {
  path: string;
  role: string;
}

export interface ContextCache {
  version: string;
  lastUpdated: string;
  commitHash: string | null;
  target: GeneratorTarget | null;
  projectContext: ProjectContext;
  fileHashes: Record<string, string>;
}

export interface ScanResult {
  context: ProjectContext;
  fileHashes: Record<string, string>;
}

export type GeneratorTarget =
  | "claude"
  | "cursor"
  | "copilot"
  | "codex"
  | "gemini"
  | "windsurf";

export interface GeneratorOutput {
  target: GeneratorTarget;
  filePath: string;
  content: string;
}
