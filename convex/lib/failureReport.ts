"use node";
// Reports a backend failure to Sentry, so a "could not test" has a record outside the Convex log.
// Without SENTRY_DSN nothing is sent. A report never carries the pasted link, a line's text or a
// visitor's address: only where it failed, a short code, and the id of the row.

export type Failure = {
  /** The part that failed. */
  where: 'ios' | 'android' | 'layout' | 'run' | 'suggestion'
  /** A short code such as TIMEOUT, or the error's class name. Never the error's message. */
  code: string
  /** The id of the run or the suggestion. */
  rowId: string
}

export type Sender = {
  send(title: string, tags: Record<string, string>): void
  flush(timeoutMs: number): Promise<boolean>
}

/** Keeps a code short and free of anything but letters, digits, and _ . - */
export function safeCode(code: string): string {
  return code.replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 60) || 'UNKNOWN'
}

/** What is sent: one title per kind of failure, so Sentry groups repeats into one issue. */
export function failureEvent(failure: Failure): { title: string; tags: Record<string, string> } {
  const code = safeCode(failure.code)
  return {
    title: `${failure.where} could not finish: ${code}`,
    tags: { where: failure.where, code, rowId: safeCode(failure.rowId) },
  }
}

/** The code for a thrown value: its class name, never its message. */
export function errorCode(error: unknown): string {
  return error instanceof Error ? error.name : 'unknown error'
}

let sentry: Sender | null = null

/** The SDK is loaded only when there is something to send, so a fault in it cannot stop an action from starting. */
async function sentrySender(dsn: string): Promise<Sender> {
  if (sentry) return sentry
  const Sentry = await import('@sentry/node')
  Sentry.init({
    dsn,
    // No automatic instrumentation: only the reports below are sent.
    defaultIntegrations: false,
    tracesSampleRate: 0,
    serverName: 'convex',
    environment: process.env.CONVEX_CLOUD_URL?.includes('avid-cheetah') ? 'development' : 'production',
  })
  sentry = {
    send: (title, tags) => {
      Sentry.captureMessage(title, { level: 'error', tags })
    },
    flush: (timeoutMs) => Sentry.flush(timeoutMs),
  }
  return sentry
}

/** Collects failures during one action, then sends them together before the action returns. */
export function failureReporter(sender?: Sender | null) {
  const failures: Failure[] = []
  return {
    add(failure: Failure): void {
      failures.push(failure)
    },
    /** Sends what was collected. It never throws: a report must not break a run. */
    async send(): Promise<number> {
      if (failures.length === 0) return 0
      try {
        const dsn = process.env.SENTRY_DSN
        const target = sender === undefined ? (dsn ? await sentrySender(dsn) : null) : sender
        if (!target) return 0
        const batch = failures.splice(0)
        for (const failure of batch) {
          const event = failureEvent(failure)
          target.send(event.title, event.tags)
        }
        await target.flush(3_000)
        return batch.length
      } catch {
        console.error('A failure report was not sent.')
        return 0
      }
    },
  }
}

export type FailureReporter = ReturnType<typeof failureReporter>
