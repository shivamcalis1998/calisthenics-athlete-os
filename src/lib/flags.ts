// Feature flags driven by public env vars.

/**
 * Test mode: bypass login + onboarding and auto-enter as a local test athlete.
 * Enable by setting NEXT_PUBLIC_TEST_MODE=true in .env.local — use for local
 * testing only. Turn it off to exercise the real Google-login / onboarding flows.
 */
export const TEST_MODE = process.env.NEXT_PUBLIC_TEST_MODE === 'true'
