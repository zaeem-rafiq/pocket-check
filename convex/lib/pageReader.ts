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
  'List up to three things a first-time visitor must be able to do or see on this page on a phone.',
  'Each must be checkable by looking at the screen after at most four taps, without signing in, paying, sending a message or changing data.',
  'Name the exact visible button, link or heading text.',
  'One short sentence each, under 90 characters, no quotation marks.',
  'Return fewer than three, or none, if the page does not support them.',
].join(' ')

export function firecrawlReader(apiKey: string): PageReader {
  // One attempt only: a retry could spend the credits twice.
  const client = new Firecrawl({ apiKey, maxRetries: 1 })
  return {
    async read(url, timeoutMs) {
      const page = await client.scrape(url, {
        formats: [{ type: 'json', schema: SUGGEST_SCHEMA, prompt: SUGGEST_PROMPT }],
        onlyMainContent: false,
        timeout: timeoutMs,
        // Otherwise the SDK may wait and send the request again, past the time given.
        autoResume: false,
      })
      // Lines written from an error or "access denied" page would test the wrong thing.
      if ((page.metadata?.statusCode ?? 200) >= 400) throw new Error('The page answered with an error.')
      return page.json
    },
  }
}
