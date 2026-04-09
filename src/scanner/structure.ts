import { join } from "node:path";
import { readdir } from "node:fs/promises";
import type { DirectoryEntry, KeyFile } from "../types.js";
import { walkDirectory, fileExists, countFilesByExtension } from "../utils/files.js";

const DIR_DESCRIPTIONS: Record<string, string> = {
  src: "Main source code",
  lib: "Library/shared code",
  app: "Application entry (Next.js App Router / similar)",
  pages: "Page components / routes",
  components: "UI components",
  hooks: "Custom React hooks",
  utils: "Utility functions",
  helpers: "Helper functions",
  services: "Service layer / API clients",
  api: "API routes / endpoints",
  routes: "Route definitions",
  controllers: "Request controllers",
  middleware: "Middleware functions",
  models: "Data models / schemas",
  entities: "Database entities",
  repositories: "Data access layer",
  types: "Type definitions",
  interfaces: "Interface definitions",
  config: "Configuration files",
  constants: "Constant values",
  assets: "Static assets (images, fonts, etc.)",
  public: "Public static files",
  static: "Static files",
  styles: "Stylesheets",
  css: "CSS files",
  tests: "Test files",
  test: "Test files",
  __tests__: "Test files",
  spec: "Test specifications",
  e2e: "End-to-end tests",
  fixtures: "Test fixtures / mock data",
  mocks: "Mock implementations",
  scripts: "Build/automation scripts",
  tools: "Development tools",
  docs: "Documentation",
  migrations: "Database migrations",
  seeds: "Database seed data",
  prisma: "Prisma ORM schema and migrations",
  graphql: "GraphQL schema and resolvers",
  proto: "Protocol Buffer definitions",
  i18n: "Internationalization / translations",
  locales: "Locale files",
  store: "State management store",
  stores: "State management stores",
  context: "Context / state providers",
  providers: "Provider components / DI",
  layouts: "Layout components",
  views: "View components / pages",
  features: "Feature modules",
  modules: "Application modules",
  domain: "Domain logic",
  core: "Core business logic",
  shared: "Shared code across modules",
  common: "Common utilities / types",
  packages: "Monorepo packages",
  apps: "Monorepo applications",
  containers: "Docker / container configs",
  deploy: "Deployment configurations",
  infra: "Infrastructure as code",
  terraform: "Terraform configurations",
  k8s: "Kubernetes manifests",
};

const KEY_FILE_ROLES: Record<string, string> = {
  "package.json": "Node.js project manifest",
  "tsconfig.json": "TypeScript configuration",
  "next.config.js": "Next.js configuration",
  "next.config.ts": "Next.js configuration",
  "next.config.mjs": "Next.js configuration",
  "vite.config.ts": "Vite build configuration",
  "vite.config.js": "Vite build configuration",
  "webpack.config.js": "Webpack build configuration",
  "tailwind.config.js": "Tailwind CSS configuration",
  "tailwind.config.ts": "Tailwind CSS configuration",
  "postcss.config.js": "PostCSS configuration",
  "eslint.config.js": "ESLint configuration",
  ".eslintrc.json": "ESLint configuration",
  ".eslintrc.js": "ESLint configuration",
  "prettier.config.js": "Prettier configuration",
  ".prettierrc": "Prettier configuration",
  "jest.config.ts": "Jest test configuration",
  "jest.config.js": "Jest test configuration",
  "vitest.config.ts": "Vitest test configuration",
  "docker-compose.yml": "Docker Compose services",
  "docker-compose.yaml": "Docker Compose services",
  "Dockerfile": "Docker container definition",
  ".dockerignore": "Docker ignore patterns",
  "Makefile": "Build automation",
  "Cargo.toml": "Rust project manifest",
  "go.mod": "Go module definition",
  "requirements.txt": "Python dependencies",
  "pyproject.toml": "Python project configuration",
  "setup.py": "Python package setup",
  "Gemfile": "Ruby dependencies",
  "pom.xml": "Maven project definition",
  "build.gradle": "Gradle build configuration",
  "composer.json": "PHP project manifest",
  ".env.example": "Environment variables template",
  "prisma/schema.prisma": "Prisma database schema",
  "drizzle.config.ts": "Drizzle ORM configuration",
  "knexfile.js": "Knex.js database configuration",
  ".github/workflows": "GitHub Actions CI/CD",
  "turbo.json": "Turborepo configuration",
  "lerna.json": "Lerna monorepo configuration",
  "nx.json": "Nx monorepo configuration",
  "pnpm-workspace.yaml": "pnpm workspace configuration",
};

export async function scanStructure(
  rootPath: string
): Promise<{ directories: DirectoryEntry[]; keyFiles: KeyFile[]; allFiles: string[] }> {
  const { dirs, files } = await walkDirectory(rootPath);

  const directories: DirectoryEntry[] = [];

  for (const dir of dirs) {
    const dirName = dir.split("/").pop() || dir;
    const depth = dir.split("/").length;

    if (depth <= 3) {
      const filesInDir = files.filter(
        (f) => f.startsWith(dir + "/") && !f.slice(dir.length + 1).includes("/")
      );

      const description =
        DIR_DESCRIPTIONS[dirName] || inferDirectoryPurpose(dirName, filesInDir);

      directories.push({
        path: dir,
        description,
        fileCount: filesInDir.length,
      });
    }
  }

  const keyFiles: KeyFile[] = [];
  for (const file of files) {
    const fileName = file.split("/").pop() || file;
    if (KEY_FILE_ROLES[fileName]) {
      keyFiles.push({ path: file, role: KEY_FILE_ROLES[fileName] });
    } else if (KEY_FILE_ROLES[file]) {
      keyFiles.push({ path: file, role: KEY_FILE_ROLES[file] });
    }
  }

  return { directories, keyFiles, allFiles: files };
}

function inferDirectoryPurpose(name: string, files: string[]): string {
  const extensions = countFilesByExtension(files);

  if (extensions["test"] || extensions["spec"]) return "Test files";
  if (extensions["css"] || extensions["scss"] || extensions["less"])
    return "Stylesheets";
  if (extensions["sql"]) return "SQL files";
  if (extensions["json"] && files.length > 5) return "JSON data files";
  if (extensions["md"]) return "Documentation";
  if (extensions["png"] || extensions["jpg"] || extensions["svg"])
    return "Image assets";

  return `${name} directory`;
}
