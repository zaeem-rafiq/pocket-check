// Every limit on runs, in one place.

/** Accepted runs over the life of the app, and per day (a UTC day). Runs that opened nothing do not count. */
export const CAPS = { total: 60, perDay: 15 }

export const MAX_LINES = 3
export const MAX_LINE_LENGTH = 140

/** The run action's own budget. Convex stops a Node action at 10 minutes; the rest is left for closing. */
export const RUN_BUDGET_MS = 8 * 60_000
/** A run still marked running after this is over: Convex has stopped its action. */
export const STUCK_RUN_MS = 11 * 60_000
/** A link check still running after this is over. */
export const STUCK_CHECK_MS = 90_000

export const OPEN_TIMEOUT_MS = 120_000
export const INSTRUCTION_TIMEOUT_MS = 100_000
export const VALIDATION_TIMEOUT_MS = 45_000
/** How long the site has to answer the link check. */
export const SITE_TIMEOUT_MS = 20_000
