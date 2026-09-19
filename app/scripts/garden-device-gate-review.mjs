#!/usr/bin/env node

/**
 * Reconcile existing local Garden physicality, tilt and audio receipts.
 * This is an evidence index only: it does not run a device, contact a service,
 * or turn emulated browser coverage into a release approval.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(new URL('../..', import.meta.url).pathname);
const output = path.join(root, 'artifacts/garden-v3/device-and-player-gate-review.json');

const readJson = async (relative) => JSON.parse(await fs.readFile(path.join(root, relative), 'utf8'));
const hashFile = async (file) => crypto.createHash('sha256').update(await fs.readFile(file)).digest('hex');
const relative = (file) => path.relative(root, file) || file;

const [physicalResults, physicalManifest, currentPhysicalResults, tiltResults, tiltManifest, currentTiltResults, audio] = await Promise.all([
  readJson('artifacts/garden-physicality/verified/results.json'),
  readJson('artifacts/garden-physicality/manifest.json'),
  readJson('artifacts/garden-physicality/current/results.json'),
  readJson('artifacts/garden-tilt/browser/results.json'),
  readJson('artifacts/garden-tilt/source-manifest.json'),
  readJson('artifacts/garden-tilt/current/results.json'),
  readJson('artifacts/garden-v3/audio-lifecycle/validation.json'),
]);

const physicalityDrift = [];
const physicalityHarnessDrift = [];
for (const entry of physicalManifest.source ?? []) {
  const file = path.isAbsolute(entry.path) ? entry.path : path.join(root, entry.path);
  const currentSha256 = await hashFile(file);
  if (currentSha256 !== entry.sha256) {
    const drift = { file: relative(file), testedSha256: entry.sha256, currentSha256 };
    (relative(file).startsWith('app/scripts/') ? physicalityHarnessDrift : physicalityDrift).push(drift);
  }
}

const tiltDrift = [];
for (const [manifestPath, testedSha256] of Object.entries(tiltManifest.files ?? {})) {
  const file = path.isAbsolute(manifestPath) ? manifestPath : path.join(root, manifestPath);
  try {
    const currentSha256 = await hashFile(file);
    if (currentSha256 !== testedSha256) tiltDrift.push({ file: relative(file), testedSha256, currentSha256 });
  } catch {
    tiltDrift.push({ file: relative(file), testedSha256, currentSha256: null, status: 'missing' });
  }
}

const report = {
  state: 'local emulation evidence index; release gates remain open',
  generatedAt: new Date().toISOString(),
  evidence: {
    physicality: {
      status: physicalResults.passed ? 'passed_emulated' : 'failed',
      testCount: 26,
      execution: physicalResults.execution,
      receipt: 'artifacts/garden-physicality/verified/results.json',
      currentSourceReceipt: 'artifacts/garden-physicality/current/results.json',
      currentSourceStatus: currentPhysicalResults.passed ? 'passed_emulated_no_video' : 'failed',
      build: 'artifacts/garden-physicality/build-final.log',
      lint: 'artifacts/garden-physicality/lint-final.log',
      sourceManifest: 'artifacts/garden-physicality/manifest.json',
      coverage: ['desktop 1440x900 WebGL UI input', '390x844 touch emulation', 'walking contact', 'swing cycle', 'wing motion', 'terrain/stone contact'],
      limits: ['Chrome fixture accounts and emulated touch only', 'current-source rerun disabled optional video recording because ffmpeg was unavailable', 'not physical iPhone/iPad/Android performance, battery or thermal evidence'],
    },
    tilt: {
      status: tiltResults.passed ? 'passed_emulated' : 'failed',
      checkGroups: tiltResults.checks?.length ?? 0,
      execution: tiltResults.execution,
      measurements: tiltResults.measurements,
      receipt: 'artifacts/garden-tilt/browser/results.json',
      sourceManifest: 'artifacts/garden-tilt/source-manifest.json',
      currentSourceReceipt: 'artifacts/garden-tilt/current/results.json',
      currentSourceBuild: 'artifacts/garden-tilt/current-build.log',
      currentSourceStatus: currentTiltResults.passed ? 'passed_emulated' : 'failed',
      limits: ['Synthetic permission branches and Chrome CDP orientation events', 'not physical sensor accuracy or OS permission UX on a phone'],
    },
    audioLifecycle: {
      status: audio.results?.errors?.length === 0 ? 'passed_isolated_browser_lifecycle' : 'failed',
      receipt: 'artifacts/garden-v3/audio-lifecycle/validation.json',
      controls: audio.controls,
      limits: audio.limits,
    },
  },
  sourceDrift: {
    physicality: physicalityDrift,
    physicalityHarness: physicalityHarnessDrift,
    tilt: tiltDrift,
    revalidationRequired: physicalityDrift.length > 0 || tiltDrift.length > 0,
    harnessRevalidationRequired: physicalityHarnessDrift.length > 0,
  },
  gates: {
    physicalPhoneAndTablet: 'not_verified',
    screenReader: 'not_verified',
    speakerMobileAutoplayBatteryThermal: 'not_verified',
    signedInProductionPlaythrough: 'not_verified',
    playerEnjoymentAndRetention: 'not_started',
  },
  conclusions: {
    localEvidenceIsUsefulForCandidateReview: true,
    currentWorkspaceCanInheritTheseReceiptsWithoutRebuild: false,
    currentSourcePhysicalityRerunPassed: currentPhysicalResults.passed === true,
    currentSourceTiltRerunPassed: currentTiltResults.passed === true,
    releaseReady: false,
  },
  nextAction: 'Rebuild and rerun the scoped physicality/tilt checks from a clean allowlisted checkout, then perform authorized physical-device and signed-in release gates.',
};

await fs.writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({
  output: relative(output),
  physicalityStatus: report.evidence.physicality.status,
  tiltCheckGroups: report.evidence.tilt.checkGroups,
  audioStatus: report.evidence.audioLifecycle.status,
  physicalityDrift: physicalityDrift.length,
  physicalityHarnessDrift: physicalityHarnessDrift.length,
  tiltDrift: tiltDrift.length,
  releaseReady: report.conclusions.releaseReady,
}, null, 2));
