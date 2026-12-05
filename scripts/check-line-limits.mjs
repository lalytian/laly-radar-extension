#!/usr/bin/env node
// Enforces strict source file line-count budgets:
// - src/App.tsx and src/app/**/*.{ts,tsx}: strictly < 400 lines
// - All src/**/*.{ts,tsx,css}: strictly <= 600 lines
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const SRC_DIR = path.join(ROOT, 'src');

const TARGET_EXTENSIONS = new Set(['.ts', '.tsx', '.css']);
const APP_MAX_EXCLUSIVE = 400;
const GLOBAL_MAX_INCLUSIVE = 600;

function collectSourceFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  for (const entry of entries) {
    const absPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(absPath));
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name);
      if (TARGET_EXTENSIONS.has(ext)) {
        results.push(absPath);
      }
    }
  }
  return results;
}

function countLines(content) {
  if (content.length === 0) return 0;
  return content.replace(/\r?\n$/, '').split(/\r?\n/).length;
}

function isAppModule(relPosix) {
  if (relPosix === 'src/App.tsx') return true;
  return (
    relPosix.startsWith('src/app/') &&
    (relPosix.endsWith('.ts') || relPosix.endsWith('.tsx'))
  );
}

function main() {
  const files = collectSourceFiles(SRC_DIR);
  const violations = [];

  for (const absPath of files) {
    const relPosix = path.relative(ROOT, absPath).split(path.sep).join('/');
    const content = fs.readFileSync(absPath, 'utf8');
    const lines = countLines(content);

    if (isAppModule(relPosix)) {
      if (lines >= APP_MAX_EXCLUSIVE) {
        violations.push({
          file: relPosix,
          lines,
          limit: `< ${APP_MAX_EXCLUSIVE}`,
        });
      }
    } else if (lines > GLOBAL_MAX_INCLUSIVE) {
      violations.push({
        file: relPosix,
        lines,
        limit: `<= ${GLOBAL_MAX_INCLUSIVE}`,
      });
    }
  }

  if (violations.length === 0) {
    console.log(`OK: All ${files.length} files in src/ satisfy line-count limits.`);
    process.exit(0);
  }

  violations.sort((a, b) => b.lines - a.lines || a.file.localeCompare(b.file));

  const fileWidth = Math.max(4, ...violations.map((v) => v.file.length));
  const linesWidth = Math.max(5, ...violations.map((v) => String(v.lines).length));
  const limitWidth = Math.max(5, ...violations.map((v) => v.limit.length));

  const header = `${'File'.padEnd(fileWidth)} | ${'Lines'.padStart(linesWidth)} | ${'Limit'.padEnd(limitWidth)}`;
  const divider = `${'-'.repeat(fileWidth)}-+-${'-'.repeat(linesWidth)}-+-${'-'.repeat(limitWidth)}`;

  console.error(`FAIL: Found ${violations.length} line-limit violation(s) across ${files.length} files in src/:\n`);
  console.error(header);
  console.error(divider);
  for (const v of violations) {
    console.error(
      `${v.file.padEnd(fileWidth)} | ${String(v.lines).padStart(linesWidth)} | ${v.limit.padEnd(limitWidth)}`
    );
  }
  process.exit(1);
}

main();
