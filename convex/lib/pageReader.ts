"use node";
// "Read this page and suggest what to test": the thin layer over Firecrawl.
// NOT VERIFIED AGAINST FIRECRAWL: the call is shaped after docs/sponsors/firecrawl/ and the SDK's
// types, and is tested only with a stand-in for the SDK.
import { Firecrawl } from 'firecrawl'

export interface PageReader {
  /** The reader's raw answer, which is untrusted. Throws when the page could not be read. */
  read(url: string, timeoutMs: number): Promise<unknown>
}

export const SUGGEST_SCHEMA = {
  type: 'object',
  properties: { lines: { type: 'array', items: { type: 'string' }, maxItems: 3 } },
  required: ['lines'],
}

export const SUGGEST_PROMPT = [
  'Write up to three test statements for this page, for a tester who opens it on a phone.',
  'Each statement is one full sentence that is either true or false, and says what must be seen or what must happen.',
  'Good examples: The Sign up button is visible without scrolling. Tapping Pricing in the menu opens a page with the heading Plans. The page shows the heading Latest articles.',
  'Bad examples, never write these: Sign up. Pricing. FAQ. A bare button or link name is not a statement.',
  'Use the exact visible text of a button, link or heading from this page inside the sentence.',
  'Each must be checkable after at most four taps, without signing in, paying, sending a message or changing data.',
  'Under 90 characters each, no quotation marks. Choose the three things that matter most to a first-time visitor.',
  'Return fewer than three, or none, if the page does not support them.',
].join(' ')

/** The pasted page itself answered with an error, which is not a fault of the service. */
export class TargetPageError extends Error {
  override name = 'TargetPageError'
}

export function firecrawlReader(apiKey: string): PageReader {
  // One attempt only: a retry could spend the credits twice.
  const client = new Firecrawl({ apiKey, maxRetries: 1 })
  return {
    async read(url, timeoutMs) {
      const page = await client.scrape(url, {
        formats: [{ type: 'json', schema: SUGGEST_SCHEMA, prompt: SUGGEST_PROMPT }],
        onlyMainContent: false,
        // A PDF costs a credit for every page parsed, so a long one is read on its first page only.
        parsers: [{ type: 'pdf', maxPages: 1 }],
        timeout: timeoutMs,
        // Otherwise the SDK may wait and send the request again, past the time given.
        autoResume: false,
      })
      // Lines written from an error or "access denied" page would test the wrong thing.
      if ((page.metadata?.statusCode ?? 200) >= 400) throw new TargetPageError()
      return page.json
    },
  }
}
