#!/usr/bin/env node
// Calcola la prossima versione dai commit convenzionali dall'ultimo tag vX.Y.Z.
//   feat:            → minor
//   fix: / perf: ... → patch
//   feat!: / BREAKING CHANGE → major
//   "Release-As: X.Y.Z" nel corpo di un commit → quella versione, se è più alta (per esempio 1.0.0)
// Senza tag precedenti usa la versione di package.json.
// Stampa "version=X.Y.Z" e "release=true|false" (formato GITHUB_OUTPUT).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// Niente shell: gli argomenti passano a git così come sono.
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

let lastTag = '';
try {
  lastTag = git('describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*');
} catch {
  // nessun tag: prima release
}

if (!lastTag) {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  console.log(`version=${version}`);
  console.log('release=true');
  process.exit(0);
}

const SEP = '---8<---';
const log = git('log', `${lastTag}..HEAD`, `--format=%B${SEP}`);
const commits = log.split(SEP).map((c) => c.trim()).filter(Boolean);

let bump = 0; // 0 nessuna, 1 patch, 2 minor, 3 major
for (const c of commits) {
  const head = c.split('\n')[0];
  if (/^\w+(\(.+\))?!:/.test(head) || /BREAKING CHANGE/.test(c)) bump = Math.max(bump, 3);
  else if (/^feat(\(.+\))?:/.test(head)) bump = Math.max(bump, 2);
  else if (/^(fix|perf|refactor|revert)(\(.+\))?:/.test(head)) bump = Math.max(bump, 1);
}

let [major, minor, patch] = lastTag.replace(/^v/, '').split('.').map(Number);
if (bump === 3) [major, minor, patch] = [major + 1, 0, 0];
else if (bump === 2) [minor, patch] = [minor + 1, 0];
else if (bump === 1) patch += 1;

// Versione scelta a mano: vale solo se è più alta di quella calcolata.
const asNum = (v) => v[0] * 1e6 + v[1] * 1e3 + v[2];
for (const c of commits) {
  const m = c.match(/^Release-As:\s*v?(\d+)\.(\d+)\.(\d+)\s*$/m);
  if (!m) continue;
  const wanted = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (asNum(wanted) > asNum([major, minor, patch])) {
    [major, minor, patch] = wanted;
    bump = Math.max(bump, 1);
  }
}

console.log(`version=${major}.${minor}.${patch}`);
console.log(`release=${bump > 0}`);
