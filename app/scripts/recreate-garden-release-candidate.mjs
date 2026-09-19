#!/usr/bin/env node

/**
 * Recreate the versioned Garden release candidate from the last committed
 * repository plus the explicitly allowlisted dirty runtime/test inputs.
 *
 * This is an audit helper. It never copies environment files, credentials, or
 * other unallowlisted working-tree changes, and it does not deploy anything.
 */

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { mkdtempSync, rmSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";

const appRoot = resolve(dirname(new URL(import.meta.url).pathname), "..");
const repoRoot = resolve(appRoot, "..");
const manifestPath = resolve(
  process.env.GARDEN_RELEASE_MANIFEST ?? join(repoRoot, "artifacts/garden-v3/release-candidate-review.json"),
);
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const outputRoot = resolve(
  process.env.GARDEN_RELEASE_CANDIDATE_DIR ?? mkdtempSync(join(tmpdir(), "garden-release-candidate-")),
);

function hashFile(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function copyInput(relativePath) {
  const source = resolve(repoRoot, relativePath);
  if (!existsSync(source)) throw new Error(`Allowlisted input is missing: ${relativePath}`);
  const destination = resolve(outputRoot, relativePath);
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(source, destination, { recursive: true, dereference: false });
  return { path: relativePath, sha256: hashFile(source) };
}

function ensureInsideRoot(path) {
  const rel = relative(repoRoot, path);
  if (rel.startsWith("..") || rel.includes(".." + "/")) throw new Error(`Path escapes repository: ${path}`);
}

mkdirSync(outputRoot, { recursive: true });
if (readdirSync(outputRoot).length > 0) {
  throw new Error(`Candidate output directory must be empty: ${outputRoot}`);
}
const archivePath = join(outputRoot, ".base.git-archive.tar");
execFileSync("git", ["archive", "--output", archivePath, "HEAD"], { cwd: repoRoot });
execFileSync("tar", ["-xf", archivePath, "-C", outputRoot]);
rmSync(archivePath, { force: true });

const runtimeInputs = Object.entries(manifest.runtimeAllowlist ?? {}).map(([path, expectedSha256]) => {
  const source = resolve(repoRoot, path);
  ensureInsideRoot(source);
  const copied = copyInput(path);
  if (copied.sha256 !== expectedSha256) {
    throw new Error(`Allowlist hash changed during recreation: ${path}`);
  }
  return copied;
});

const testHarnessInputs = (manifest.testHarnessOnly ?? []).map((path) => {
  const source = resolve(repoRoot, path);
  ensureInsideRoot(source);
  return copyInput(path);
});

const sourceNodeModules = join(appRoot, "node_modules");
const candidateNodeModules = join(outputRoot, "app/node_modules");
if (existsSync(sourceNodeModules) && !existsSync(candidateNodeModules)) {
  symlinkSync(sourceNodeModules, candidateNodeModules, "dir");
}

const baseCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).trim();
const receipt = {
  state: "recreated clean scoped candidate; no deployment",
  createdAt: new Date().toISOString(),
  outputRoot,
  baseCommit,
  manifestPath,
  runtimeInputs,
  testHarnessInputs,
  nodeModulesLinked: existsSync(candidateNodeModules),
  excluded: [".env", ".env.local", "credentials", "unallowlisted working-tree files"],
};
writeFileSync(join(outputRoot, "release-candidate-recreation.json"), JSON.stringify(receipt, null, 2) + "\n");
console.log(JSON.stringify({
  outputRoot,
  baseCommit,
  runtimeInputs: runtimeInputs.length,
  testHarnessInputs: testHarnessInputs.length,
  nodeModulesLinked: receipt.nodeModulesLinked,
}, null, 2));
