import { join } from "node:path";
import type { DependencyInfo, DependencyEntry } from "../types.js";
import { readJsonFile, readTextFile, fileExists } from "../utils/files.js";

interface PackageJson {
  name?: string;
  version?: string;
  description?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

interface CargoToml {
  package?: { name?: string; version?: string };
  dependencies?: Record<string, string | { version: string }>;
  "dev-dependencies"?: Record<string, string | { version: string }>;
}

const KNOWN_PURPOSES: Record<string, string> = {
  // Frontend
  react: "UI library",
  "react-dom": "React DOM rendering",
  "react-router-dom": "Client-side routing",
  vue: "UI framework",
  "vue-router": "Vue routing",
  svelte: "UI compiler/framework",
  angular: "UI framework",
  "solid-js": "Reactive UI library",

  // Meta-frameworks
  next: "React fullstack framework",
  nuxt: "Vue fullstack framework",
  "gatsby": "React static site generator",
  remix: "React fullstack framework",
  astro: "Content-focused framework",

  // Backend
  express: "HTTP server framework",
  fastify: "High-performance HTTP framework",
  koa: "Lightweight HTTP framework",
  hono: "Ultra-fast web framework",
  "@nestjs/core": "Enterprise Node.js framework",
  "socket.io": "Real-time WebSocket library",

  // Database / ORM
  prisma: "Type-safe ORM",
  "@prisma/client": "Prisma database client",
  drizzle: "Lightweight ORM",
  "drizzle-orm": "TypeScript ORM",
  typeorm: "TypeScript ORM",
  sequelize: "Promise-based ORM",
  mongoose: "MongoDB ODM",
  knex: "SQL query builder",
  pg: "PostgreSQL client",
  mysql2: "MySQL client",
  redis: "Redis client",
  ioredis: "Redis client",

  // State management
  zustand: "Lightweight state management",
  redux: "Predictable state container",
  "@reduxjs/toolkit": "Redux toolkit",
  jotai: "Atomic state management",
  recoil: "State management for React",
  mobx: "Reactive state management",
  pinia: "Vue state management",
  vuex: "Vue state management",

  // Styling
  tailwindcss: "Utility-first CSS framework",
  "styled-components": "CSS-in-JS library",
  "@emotion/react": "CSS-in-JS library",
  sass: "CSS preprocessor",
  less: "CSS preprocessor",

  // Testing
  jest: "Testing framework",
  vitest: "Vite-native testing framework",
  mocha: "Test runner",
  playwright: "E2E browser testing",
  "@playwright/test": "Playwright test runner",
  cypress: "E2E testing framework",
  "@testing-library/react": "React component testing",

  // Build
  vite: "Fast build tool",
  webpack: "Module bundler",
  esbuild: "Ultra-fast bundler",
  turbo: "Monorepo build system",
  rollup: "ES module bundler",
  tsup: "TypeScript bundler",

  // Auth
  "next-auth": "Authentication for Next.js",
  passport: "Authentication middleware",
  jsonwebtoken: "JWT token library",
  bcrypt: "Password hashing",
  "@clerk/nextjs": "Auth & user management",
  "@auth/core": "Auth.js core",

  // API / Validation
  zod: "Schema validation",
  joi: "Object schema validation",
  yup: "Schema validation",
  axios: "HTTP client",
  "node-fetch": "Fetch API for Node",
  graphql: "GraphQL runtime",
  "@trpc/server": "End-to-end type-safe APIs",
  "@trpc/client": "tRPC client",

  // Utilities
  lodash: "Utility functions",
  dayjs: "Date manipulation",
  "date-fns": "Date utility functions",
  uuid: "UUID generator",
  chalk: "Terminal string styling",
  commander: "CLI framework",
  dotenv: "Environment variable loader",
  winston: "Logging library",
  pino: "Fast JSON logger",

  // Linting
  eslint: "JavaScript linter",
  prettier: "Code formatter",
  "@biomejs/biome": "Fast linter & formatter",

  // Documentation
  typedoc: "TypeScript documentation generator",
  storybook: "UI component explorer",
  "@storybook/react": "Storybook for React",
};

export async function scanDependencies(
  rootPath: string,
  allFiles: string[]
): Promise<DependencyInfo> {
  // Try Node.js (package.json)
  const pkgJson = await readJsonFile<PackageJson>(join(rootPath, "package.json"));
  if (pkgJson) {
    return scanNodeDependencies(rootPath, pkgJson);
  }

  // Try Python (requirements.txt / pyproject.toml)
  if (allFiles.includes("requirements.txt")) {
    return scanPythonRequirements(rootPath);
  }

  if (allFiles.includes("pyproject.toml")) {
    return scanPyProject(rootPath);
  }

  // Try Go (go.mod)
  if (allFiles.includes("go.mod")) {
    return scanGoMod(rootPath);
  }

  return {
    runtime: [],
    dev: [],
    packageManager: "unknown",
    lockFile: null,
  };
}

async function scanNodeDependencies(
  rootPath: string,
  pkgJson: PackageJson
): Promise<DependencyInfo> {
  const runtime: DependencyEntry[] = [];
  const dev: DependencyEntry[] = [];

  if (pkgJson.dependencies) {
    for (const [name, version] of Object.entries(pkgJson.dependencies)) {
      runtime.push({
        name,
        version,
        purpose: KNOWN_PURPOSES[name],
      });
    }
  }

  if (pkgJson.devDependencies) {
    for (const [name, version] of Object.entries(pkgJson.devDependencies)) {
      dev.push({
        name,
        version,
        purpose: KNOWN_PURPOSES[name],
      });
    }
  }

  let packageManager = "npm";
  let lockFile: string | null = null;

  if (await fileExists(join(rootPath, "pnpm-lock.yaml"))) {
    packageManager = "pnpm";
    lockFile = "pnpm-lock.yaml";
  } else if (await fileExists(join(rootPath, "yarn.lock"))) {
    packageManager = "yarn";
    lockFile = "yarn.lock";
  } else if (await fileExists(join(rootPath, "bun.lockb"))) {
    packageManager = "bun";
    lockFile = "bun.lockb";
  } else if (await fileExists(join(rootPath, "package-lock.json"))) {
    packageManager = "npm";
    lockFile = "package-lock.json";
  }

  return { runtime, dev, packageManager, lockFile };
}

async function scanPythonRequirements(rootPath: string): Promise<DependencyInfo> {
  const content = await readTextFile(join(rootPath, "requirements.txt"));
  if (!content) return { runtime: [], dev: [], packageManager: "pip", lockFile: null };

  const runtime: DependencyEntry[] = content
    .split("\n")
    .filter((line) => line.trim() && !line.startsWith("#"))
    .map((line) => {
      const match = line.match(/^([a-zA-Z0-9_-]+)\s*([><=!~]+.+)?/);
      return match
        ? { name: match[1], version: match[2] || "*" }
        : { name: line.trim(), version: "*" };
    });

  return { runtime, dev: [], packageManager: "pip", lockFile: "requirements.txt" };
}

async function scanPyProject(rootPath: string): Promise<DependencyInfo> {
  const content = await readTextFile(join(rootPath, "pyproject.toml"));
  if (!content) return { runtime: [], dev: [], packageManager: "pip", lockFile: null };

  const runtime: DependencyEntry[] = [];
  const depMatch = content.match(/\[project\][\s\S]*?dependencies\s*=\s*\[([\s\S]*?)\]/);
  if (depMatch) {
    const deps = depMatch[1].match(/"([^"]+)"/g);
    if (deps) {
      for (const dep of deps) {
        const name = dep.replace(/"/g, "").split(/[><=!~]/)[0].trim();
        runtime.push({ name, version: "*" });
      }
    }
  }

  const pm = content.includes("[tool.poetry]") ? "poetry" : "pip";
  return { runtime, dev: [], packageManager: pm, lockFile: null };
}

async function scanGoMod(rootPath: string): Promise<DependencyInfo> {
  const content = await readTextFile(join(rootPath, "go.mod"));
  if (!content) return { runtime: [], dev: [], packageManager: "go", lockFile: "go.sum" };

  const runtime: DependencyEntry[] = [];
  const reqBlock = content.match(/require\s*\(([\s\S]*?)\)/);
  if (reqBlock) {
    const lines = reqBlock[1].split("\n").filter((l) => l.trim());
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      if (parts.length >= 2) {
        runtime.push({ name: parts[0], version: parts[1] });
      }
    }
  }

  return { runtime, dev: [], packageManager: "go", lockFile: "go.sum" };
}
