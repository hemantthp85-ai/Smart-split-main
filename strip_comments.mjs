// strip_comments.mjs
// Removes all pure comment lines from src/ (JS/JSX) and backend/ (Python).
// - Keeps inline comments at the end of code lines
// - Removes lines that are ONLY a comment
// - Handles multi-line block comments and JSX comments
// - Collapses 3+ consecutive blank lines into 2

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;

// ─── helpers ────────────────────────────────────────────────────────────────

/**
 * Strip comments from a JS/JSX/TS/TSX file content.
 * Strategy: iterate character by character tracking state.
 */
function stripJSComments(src) {
  let out = '';
  let i = 0;
  const len = src.length;

  // We process line by line after a first pass that removes block comments
  // First, remove /* ... */ block comments (including JSX {/* */})
  let noBlock = '';
  let j = 0;
  while (j < len) {
    // JSX comment  {/*  */}
    if (src[j] === '{' && src[j+1] === '/' && src[j+2] === '*') {
      // skip until */}
      j += 3;
      while (j < len) {
        if (src[j] === '*' && src[j+1] === '/' && src[j+2] === '}') {
          j += 3;
          break;
        }
        // preserve newlines so line numbers stay sane
        if (src[j] === '\n') noBlock += '\n';
        j++;
      }
      continue;
    }
    // Regular block comment  /* ... */
    if (src[j] === '/' && src[j+1] === '*') {
      j += 2;
      while (j < len) {
        if (src[j] === '*' && src[j+1] === '/') { j += 2; break; }
        if (src[j] === '\n') noBlock += '\n';
        j++;
      }
      continue;
    }
    // String literals — skip so we don't mangle // inside strings
    if (src[j] === '"' || src[j] === "'" || src[j] === '`') {
      const q = src[j];
      noBlock += src[j++];
      while (j < len) {
        if (src[j] === '\\') { noBlock += src[j++]; noBlock += src[j++]; continue; }
        noBlock += src[j];
        if (src[j++] === q) break;
      }
      continue;
    }
    noBlock += src[j++];
  }

  // Now remove pure // comment lines
  const lines = noBlock.split('\n');
  const clean = [];
  for (const line of lines) {
    const trimmed = line.trim();
    // Pure comment line — starts with //
    if (trimmed.startsWith('//')) continue;
    clean.push(line);
  }

  // Collapse 3+ blank lines into 2
  const collapsed = [];
  let blankRun = 0;
  for (const line of clean) {
    if (line.trim() === '') {
      blankRun++;
      if (blankRun <= 2) collapsed.push(line);
    } else {
      blankRun = 0;
      collapsed.push(line);
    }
  }

  return collapsed.join('\n');
}

/**
 * Strip comments from a Python file.
 * - Removes lines that are purely # comments (not shebangs)
 * - Keeps inline # comments at end of code lines
 */
function stripPythonComments(src) {
  const lines = src.split('\n');
  const clean = [];
  let blankRun = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Shebang — always keep
    if (trimmed.startsWith('#!')) { clean.push(line); blankRun = 0; continue; }

    // Pure comment line
    if (trimmed.startsWith('#')) continue;

    // Blank line collapse
    if (trimmed === '') {
      blankRun++;
      if (blankRun <= 2) clean.push(line);
      continue;
    }

    blankRun = 0;
    clean.push(line);
  }

  return clean.join('\n');
}

// ─── file walker ────────────────────────────────────────────────────────────

const JS_EXTS  = new Set(['.js', '.jsx', '.ts', '.tsx']);
const PY_EXTS  = new Set(['.py']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'android', 'ios', 'dist', 'build']);

function walkDir(dir, cb) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDir(full, cb);
    } else {
      cb(full);
    }
  }
}

let totalFiles = 0;
let changedFiles = 0;

const targets = [
  path.join(ROOT, 'src'),
  path.join(ROOT, 'backend'),
];

for (const dir of targets) {
  if (!fs.existsSync(dir)) continue;
  walkDir(dir, (filePath) => {
    const ext = path.extname(filePath).toLowerCase();
    let strip = null;
    if (JS_EXTS.has(ext))  strip = stripJSComments;
    if (PY_EXTS.has(ext))  strip = stripPythonComments;
    if (!strip) return;

    totalFiles++;
    const original = fs.readFileSync(filePath, 'utf8');
    const cleaned  = strip(original);
    if (cleaned !== original) {
      fs.writeFileSync(filePath, cleaned, 'utf8');
      changedFiles++;
      console.log(`  stripped: ${path.relative(ROOT, filePath)}`);
    }
  });
}

console.log(`\nDone. Processed ${totalFiles} files, modified ${changedFiles}.`);
