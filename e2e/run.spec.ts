import { expect, test } from '@playwright/test'
import { heading } from './fixtures.ts'

test('shows each step while the run is going', async ({ page }) => {
  await page.goto('/r/live')
  await expect(page.getByText('Running', { exact: true })).toBeVisible()
  await expect(page.getByText('Step 3 · trying')).toBeVisible()
  await expect(page.getByText('Step 2 · fail')).toBeVisible()
  await expect(page.getByAltText('Newest screenshot of latchbox.example on the cloud iPhone')).toBeVisible()
  await expect(page.getByRole('row', { name: /pricing page/ })).toContainText('✕ Fail')
  await expect(page.getByText('The menu opened, but no Pricing link was visible.')).toBeVisible()

  await page.goto('/r/starting')
  await expect(page.getByText('Starting phones')).toBeVisible()
  await expect(page.getByText('measuring…')).toHaveCount(2)

  await page.goto('/r/layout-only')
  await expect(page.getByText('this run only measures the layout')).toBeVisible()

  await page.goto('/r/phone-failed')
  await expect(page.getByRole('alert')).toContainText('The Android phone did not start. The iPhone run continues.')
  await expect(page.getByRole('row', { name: /pricing page/ })).toContainText('– No run')

  await page.goto('/r/queued')
  await expect(page.getByText('You are number 2 in line.')).toBeVisible()
})

test('reports verdicts, reasons and measured layout faults', async ({ page }) => {
  await page.goto('/r/done')
  await heading(page, '1 of 3 fails on Android')
  await expect(page.getByText('All 3 pass on iPhone. Code measured 2 layout faults.')).toBeVisible()
  await expect(page.getByText('The menu opened, but no Pricing link was visible.')).toBeVisible()
  await expect(page.getByText('Measured by code · Chrome 390 px')).toBeVisible()
  await expect(page.getByText('34 px')).toBeVisible()
  await expect(page.getByAltText('Screenshot of latchbox.example on the cloud Android')).toBeVisible()
  // Reloading the same link shows the same report.
  await page.reload()
  await heading(page, '1 of 3 fails on Android')

  await page.goto('/r/passed')
  await heading(page, 'All 3 pass on both phones')
})

test('copies the report link and starts the same test again', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/r/done')
  await page.getByRole('button', { name: 'Copy link' }).click()
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url())
  await page.getByRole('button', { name: 'Test again' }).click()
  await expect(page.getByRole('textbox', { name: 'Link to your app' })).toHaveValue('https://latchbox.example/')
  await expect(page.getByRole('textbox', { name: 'Must work, line 2' })).toHaveValue('The pricing page opens from the menu')
})

test('says when a report is loading, missing or did not finish', async ({ page }) => {
  await page.goto('/r/loading')
  await expect(page.getByRole('heading', { name: 'Loading the report' })).toBeAttached()

  await page.goto('/r/nothing-here')
  await heading(page, 'This report does not exist')

  await page.goto('/r/did-not-finish')
  await heading(page, 'This run did not finish')
  await expect(page.getByText('nothing here counts as a pass or a fail')).toBeVisible()
  await expect(page.getByText('✕ Fail')).toHaveCount(0)

  await page.goto('/r/refused')
  await heading(page, 'This run did not start')
})
