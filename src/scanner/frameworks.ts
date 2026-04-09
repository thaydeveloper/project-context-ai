import type { FrameworkInfo, FrameworkCategory, DependencyEntry } from "../types.js";
import { fileExists } from "../utils/files.js";
import { join } from "node:path";

interface FrameworkDetector {
  name: string;
  category: FrameworkCategory;
  detect: (deps: string[], allFiles: string[]) => boolean;
  depName?: string;
}

const FRAMEWORK_DETECTORS: FrameworkDetector[] = [
  // Frontend frameworks
  { name: "Next.js", category: "frontend", depName: "next", detect: (deps) => deps.includes("next") },
  { name: "React", category: "frontend", depName: "react", detect: (deps) => deps.includes("react") && !deps.includes("next") && !deps.includes("gatsby") && !deps.includes("remix") },
  { name: "Vue.js", category: "frontend", depName: "vue", detect: (deps) => deps.includes("vue") && !deps.includes("nuxt") },
  { name: "Nuxt", category: "frontend", depName: "nuxt", detect: (deps) => deps.includes("nuxt") },
  { name: "Svelte", category: "frontend", depName: "svelte", detect: (deps) => deps.includes("svelte") },
  { name: "SvelteKit", category: "frontend", depName: "@sveltejs/kit", detect: (deps) => deps.includes("@sveltejs/kit") },
  { name: "Angular", category: "frontend", depName: "@angular/core", detect: (deps) => deps.includes("@angular/core") },
  { name: "Solid.js", category: "frontend", depName: "solid-js", detect: (deps) => deps.includes("solid-js") },
  { name: "Astro", category: "frontend", depName: "astro", detect: (deps) => deps.includes("astro") },
  { name: "Gatsby", category: "frontend", depName: "gatsby", detect: (deps) => deps.includes("gatsby") },
  { name: "Remix", category: "frontend", depName: "@remix-run/node", detect: (deps) => deps.includes("@remix-run/node") || deps.includes("@remix-run/react") },

  // Backend frameworks
  { name: "Express", category: "backend", depName: "express", detect: (deps) => deps.includes("express") },
  { name: "Fastify", category: "backend", depName: "fastify", detect: (deps) => deps.includes("fastify") },
  { name: "NestJS", category: "backend", depName: "@nestjs/core", detect: (deps) => deps.includes("@nestjs/core") },
  { name: "Hono", category: "backend", depName: "hono", detect: (deps) => deps.includes("hono") },
  { name: "Koa", category: "backend", depName: "koa", detect: (deps) => deps.includes("koa") },
  { name: "Elysia", category: "backend", depName: "elysia", detect: (deps) => deps.includes("elysia") },
  { name: "Django", category: "backend", detect: (_, files) => files.includes("manage.py") && files.some(f => f.includes("settings.py")) },
  { name: "Flask", category: "backend", detect: (deps) => deps.includes("flask") },
  { name: "FastAPI", category: "backend", detect: (deps) => deps.includes("fastapi") },
  { name: "Spring Boot", category: "backend", detect: (_, files) => files.some(f => f.includes("pom.xml") || f.includes("build.gradle")) && files.some(f => f.includes("Application.java") || f.includes("Application.kt")) },
  { name: "Rails", category: "backend", detect: (_, files) => files.includes("Gemfile") && files.includes("config/routes.rb") },
  { name: "Laravel", category: "backend", detect: (_, files) => files.includes("artisan") && files.includes("composer.json") },
  { name: "Gin", category: "backend", detect: (deps) => deps.includes("github.com/gin-gonic/gin") },
  { name: "Fiber", category: "backend", detect: (deps) => deps.includes("github.com/gofiber/fiber") },

  // Testing
  { name: "Jest", category: "testing", depName: "jest", detect: (deps) => deps.includes("jest") },
  { name: "Vitest", category: "testing", depName: "vitest", detect: (deps) => deps.includes("vitest") },
  { name: "Playwright", category: "testing", depName: "@playwright/test", detect: (deps) => deps.includes("@playwright/test") || deps.includes("playwright") },
  { name: "Cypress", category: "testing", depName: "cypress", detect: (deps) => deps.includes("cypress") },
  { name: "Testing Library", category: "testing", depName: "@testing-library/react", detect: (deps) => deps.some(d => d.startsWith("@testing-library/")) },
  { name: "Pytest", category: "testing", detect: (deps) => deps.includes("pytest") },

  // Styling
  { name: "Tailwind CSS", category: "styling", depName: "tailwindcss", detect: (deps) => deps.includes("tailwindcss") },
  { name: "Styled Components", category: "styling", depName: "styled-components", detect: (deps) => deps.includes("styled-components") },
  { name: "Emotion", category: "styling", depName: "@emotion/react", detect: (deps) => deps.includes("@emotion/react") },
  { name: "Sass", category: "styling", depName: "sass", detect: (deps) => deps.includes("sass") || deps.includes("node-sass") },
  { name: "Shadcn/UI", category: "styling", detect: (_, files) => files.some(f => f.includes("components/ui/button")) },

  // ORM / Database
  { name: "Prisma", category: "orm", depName: "prisma", detect: (deps) => deps.includes("prisma") || deps.includes("@prisma/client") },
  { name: "Drizzle", category: "orm", depName: "drizzle-orm", detect: (deps) => deps.includes("drizzle-orm") },
  { name: "TypeORM", category: "orm", depName: "typeorm", detect: (deps) => deps.includes("typeorm") },
  { name: "Sequelize", category: "orm", depName: "sequelize", detect: (deps) => deps.includes("sequelize") },
  { name: "Mongoose", category: "orm", depName: "mongoose", detect: (deps) => deps.includes("mongoose") },

  // State management
  { name: "Zustand", category: "state", depName: "zustand", detect: (deps) => deps.includes("zustand") },
  { name: "Redux Toolkit", category: "state", depName: "@reduxjs/toolkit", detect: (deps) => deps.includes("@reduxjs/toolkit") },
  { name: "Jotai", category: "state", depName: "jotai", detect: (deps) => deps.includes("jotai") },
  { name: "Pinia", category: "state", depName: "pinia", detect: (deps) => deps.includes("pinia") },
  { name: "MobX", category: "state", depName: "mobx", detect: (deps) => deps.includes("mobx") },

  // Build tools
  { name: "Vite", category: "build", depName: "vite", detect: (deps) => deps.includes("vite") },
  { name: "Webpack", category: "build", depName: "webpack", detect: (deps) => deps.includes("webpack") },
  { name: "Turbo", category: "build", depName: "turbo", detect: (deps) => deps.includes("turbo") },
  { name: "tsup", category: "build", depName: "tsup", detect: (deps) => deps.includes("tsup") },
  { name: "esbuild", category: "build", depName: "esbuild", detect: (deps) => deps.includes("esbuild") },

  // Linting
  { name: "ESLint", category: "linting", depName: "eslint", detect: (deps) => deps.includes("eslint") },
  { name: "Biome", category: "linting", depName: "@biomejs/biome", detect: (deps) => deps.includes("@biomejs/biome") },
  { name: "Prettier", category: "linting", depName: "prettier", detect: (deps) => deps.includes("prettier") },

  // Auth
  { name: "NextAuth", category: "auth", depName: "next-auth", detect: (deps) => deps.includes("next-auth") },
  { name: "Clerk", category: "auth", depName: "@clerk/nextjs", detect: (deps) => deps.some(d => d.startsWith("@clerk/")) },
  { name: "Auth.js", category: "auth", depName: "@auth/core", detect: (deps) => deps.includes("@auth/core") },
];

export function detectFrameworks(
  allDeps: DependencyEntry[],
  allFiles: string[]
): FrameworkInfo[] {
  const depNames = allDeps.map((d) => d.name);
  const detected: FrameworkInfo[] = [];

  for (const detector of FRAMEWORK_DETECTORS) {
    if (detector.detect(depNames, allFiles)) {
      const dep = detector.depName
        ? allDeps.find((d) => d.name === detector.depName)
        : undefined;

      detected.push({
        name: detector.name,
        version: dep?.version || "detected",
        category: detector.category,
      });
    }
  }

  return detected;
}
