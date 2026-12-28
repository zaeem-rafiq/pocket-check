// Every limit on runs, in one place.

/** Accepted runs over the life of the app, and per day (a UTC day). Runs that opened nothing do not count. */
export const CAPS = { total: 60, perDay: 15, reserve: 20, reservePerDay: 5 }
// The last `reserve` runs of the total are held back for judges: at most `reservePerDay` of them a day.

/**
 * Limits for one internet address. A counted run is one that used up a place in the caps; an attempt is
 * any press of the button, refused and refunded ones too. Only a salted hash of the address is kept.
 */
export const ADDRESS_LIMITS = { countedPerDay: 2, attemptsPerHour: 6, keepMs: 2 * 24 * 60 * 60_000 }

/** "Suggest three lines": each one costs Firecrawl credits. Days are UTC days. Rows are deleted after `keepMs`. */
/** At 5 credits each, `totalPerMonth` keeps a UTC month inside Firecrawl's free 1,000 credits. */
export const SUGGESTION_LIMITS = { perAddressPerDay: 5, totalPerDay: 30, totalPerMonth: 180, keepMs: 2 * 24 * 60 * 60_000 }
/** The whole suggestion action, link check included. */
export const SUGGEST_ACTION_MS = 45_000
/** The most Firecrawl is given to read one page. */
export const SCRAPE_TIMEOUT_MS = 30_000
/** A suggestion still marked reading after this is over. */
export const STUCK_READING_MS = 90_000

export const MAX_LINES = 3
export const MAX_LINE_LENGTH = 140

/**
 * The run action's own budget, counted from the action's start. Convex stops a Node action at 600 s.
 * Worst case, in seconds:
 * - A phone: open (120) is inside the budget. A line or the browser-ready step starts only with 55 left,
 *   and instruction and validation timeouts are cut to what is left, so neither ends after the budget.
 *   After it, at most one last picture (30) and the close (30) remain: 480 + 60 = 540.
 * - A run with no lines: open 120 + open link 30 + settle 3 + picture 30 + close 30 = 213.
 * - Chrome: open 120 + address 30 + connect 30 + load 20 + wait 1.5 + measure 20 + final address 10
 *   + disconnect 30 + close 30 = 291.5.
 * The two phones and Chrome run in parallel, so the action ends by 540, leaving 60 for database writes.
 * This relies on the Revyl SDK keeping its own start and step timeouts.
 */
export const RUN_BUDGET_MS = 8 * 60_000
/** A run still marked running after this is over: Convex has stopped its action. */
export const STUCK_RUN_MS = 11 * 60_000
/** A link check still running after this is over. */
export const STUCK_CHECK_MS = 90_000

export const OPEN_TIMEOUT_MS = 120_000
export const INSTRUCTION_TIMEOUT_MS = 100_000
export const VALIDATION_TIMEOUT_MS = 45_000
/** Bound for calls that have no timeout of their own. */
export const CALL_LIMIT_MS = 30_000
/** The shortest instruction worth starting, and the time kept spare between it and the judgment. */
export const MIN_STEP_MS = 5_000
export const STEP_MARGIN_MS = 5_000
/** How long the site has to answer the link check. */
export const SITE_TIMEOUT_MS = 20_000
