"use node";
// The real runner, on the Revyl Verify SDK. It reads REVYL_API_KEY from the environment.
// NOT VERIFIED AGAINST REVYL: type-checked only. No session has been opened with it.
import { open, type TargetConfig } from '@revyl/verify'
import { createRunner, type Platform } from './phoneRunner.ts'

// A backstop: Revyl stops a session that was left open after this many idle seconds.
const IDLE_SECONDS = 300

export function revylTarget(platform: Platform, url: string): TargetConfig {
  if (platform === 'web') {
    return { platform, app: { url }, viewport: { width: 390, height: 844 }, idleTimeoutSeconds: IDLE_SECONDS }
  }
  // A phone session needs an app already on the device; the runner then opens the link from it.
  const bundleId = platform === 'ios' ? 'com.apple.Preferences' : 'com.android.settings'
  return { platform, app: { bundleId }, idleTimeoutSeconds: IDLE_SECONDS }
}

export const revylRunner = createRunner((platform, url) => open(revylTarget(platform, url), { log: false }))
