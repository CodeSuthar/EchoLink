/**
 * EchoLink - Automated Documentation Sync Engine
 *
 * Synchronizes repository source files (README.md, CHANGELOG.md) into the VitePress
 * documentation structure, ensuring zero drift and maintaining a single source of truth.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const docsDir = path.join(rootDir, "docs");

// Target directories
const dirs = [
  path.join(docsDir, "getting-started"),
  path.join(docsDir, "architecture"),
  path.join(docsDir, "api"),
  path.join(docsDir, "features"),
  path.join(docsDir, "configuration"),
  path.join(docsDir, "examples"),
  path.join(docsDir, "troubleshooting"),
  path.join(docsDir, "about"),
  path.join(docsDir, "public"),
];

for (const dir of dirs) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

// 1. Sync README.md to docs/getting-started/readme.md
const readmePath = path.join(rootDir, "README.md");
const targetReadmePath = path.join(docsDir, "getting-started", "readme.md");

if (fs.existsSync(readmePath)) {
  let content = fs.readFileSync(readmePath, "utf-8");

  // Fix relative links for docs context
  content = content.replace(/\(LICENSE\)/g, "(https://github.com/CodeSuthar/EchoLink/blob/main/LICENSE)");

  // Convert paired JavaScript and TypeScript headings into VitePress ::: code-group tabs
  const jsTsPattern = /#{3,4}\s+JavaScript\s*\r?\n+```javascript\s*\r?\n([\s\S]*?)\r?\n```\s*\r?\n+#{3,4}\s+TypeScript\s*\r?\n+```typescript\s*\r?\n([\s\S]*?)\r?\n```/g;
  content = content.replace(jsTsPattern, (_match, jsCode, tsCode) => {
    return `::: code-group\n\n\`\`\`javascript [JavaScript]\n${jsCode.trim()}\n\`\`\`\n\n\`\`\`typescript [TypeScript]\n${tsCode.trim()}\n\`\`\`\n\n:::`;
  });

  const frontmatter = `---
title: Repository README
description: Direct synchronization of the root EchoLink repository README.
outline: deep
---

`;

  fs.writeFileSync(targetReadmePath, frontmatter + content, "utf-8");
  console.log("✓ Synced root README.md -> docs/getting-started/readme.md");
}

// 2. Sync CHANGELOG.md to docs/about/changelog.md
const changelogPath = path.join(rootDir, "CHANGELOG.md");
const targetChangelogPath = path.join(docsDir, "about", "changelog.md");

if (fs.existsSync(changelogPath)) {
  const content = fs.readFileSync(changelogPath, "utf-8");
  const frontmatter = `---
title: Release Changelog
description: Official version release history and release notes for EchoLink.
outline: deep
---

`;

  fs.writeFileSync(targetChangelogPath, frontmatter + content, "utf-8");
  console.log("✓ Synced root CHANGELOG.md -> docs/about/changelog.md");
}

console.log("EchoLink documentation synchronization completed successfully.");
