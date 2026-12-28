"use node";
// The real runner, on the Revyl Verify SDK. It reads REVYL_API_KEY from the environment.
// The targets and calls are those of scripts/revyl-spike.mts, which ran against Revyl on 2026-12-21.
// Ran against Revyl through the app from 2026-12-22 (see hackathon.md). The unit tests use fakeRunner.ts.
import { open, type TargetConfig } from '@revyl/verify'
import { OPEN_TIMEOUT_MS } from './config.ts'
import { createRunner, type Platform } from './phoneRunner.ts'

// A backstop: Revyl stops a session that was left open after this many idle seconds.
const IDLE_SECONDS = 180

export function revylTarget(platform: Platform, url: string): TargetConfig {
  if (platform === 'web') {
    return {
      platform,
      app: { url },
      viewport: { width: 390, height: 844 },
      startTimeout: OPEN_TIMEOUT_MS,
      idleTimeoutSeconds: IDLE_SECONDS,
    }
  }
  // A phone session needs an app already on the device; the runner then opens the link from it.
  const bundleId = platform === 'ios' ? 'com.apple.Preferences' : 'com.android.settings'
  return { platform, app: { bundleId }, startTimeout: OPEN_TIMEOUT_MS, idleTimeoutSeconds: IDLE_SECONDS }
}

const openSession = (platform: Platform, url: string) => open(revylTarget(platform, url), { log: false })

export const revylRunner = createRunner(openSession)

/** A Chrome session at phone width, for the layout measurement. */
export const openWebSession = (url: string) => openSession('web', url)
