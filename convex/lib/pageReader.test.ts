// The exact call made to the Firecrawl SDK, with the SDK replaced. NOT VERIFIED AGAINST FIRECRAWL.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { firecrawlReader, SUGGEST_PROMPT, SUGGEST_SCHEMA } from './pageReader.ts'

const sdk = vi.hoisted(() => ({ options: [] as unknown[], calls: [] as unknown[][], page: {} as unknown }))

vi.mock('firecrawl', () => ({
  Firecrawl: class {
    constructor(options: unknown) {
      sdk.options.push(options)
    }
    async scrape(...args: unknown[]) {
      sdk.calls.push(args)
      return sdk.page
    }
  },
}))

beforeEach(() => {
  sdk.options = []
  sdk.calls = []
  sdk.page = { json: { lines: ['One'] }, metadata: { statusCode: 200 } }
})

describe('the Firecrawl reader', () => {
  it('asks once for JSON from the whole page, within the time given', async () => {
    expect(await firecrawlReader('test-value-not-a-key').read('https://example.com/', 30_000)).toEqual({ lines: ['One'] })
    expect(sdk.options).toEqual([{ apiKey: 'test-value-not-a-key', maxRetries: 1 }])
    expect(sdk.calls).toEqual([
      [
        'https://example.com/',
        { formats: [{ type: 'json', schema: SUGGEST_SCHEMA, prompt: SUGGEST_PROMPT }], onlyMainContent: false, parsers: [{ type: 'pdf', maxPages: 1 }], timeout: 30_000, autoResume: false },
      ],
    ])
  })

  it('treats an error page as not read', async () => {
    sdk.page = { json: { lines: ['Access denied is visible'] }, metadata: { statusCode: 403 } }
    await expect(firecrawlReader('test-value-not-a-key').read('https://example.com/', 30_000)).rejects.toMatchObject({ name: 'TargetPageError' })
  })
})
