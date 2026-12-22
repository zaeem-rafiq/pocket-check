import { expect, test } from '@playwright/test'
import { heading } from './fixtures.ts'

test('lists measured entries and filters them', async ({ page }) => {
  await page.goto('/board?board=data')
  await heading(page, 'Build Break on a phone')
  await expect(page.getByRole('listitem')).toHaveCount(6)
  await page.getByRole('button', { name: 'Small targets 2' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(2)
  await expect(page.getByRole('listitem').first()).toContainText('2 small')
  await page.getByRole('button', { name: 'None 4' }).click()
  await expect(page.getByRole('listitem')).toHaveCount(4)
})

test('says when the board is empty, loading or did not load', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Board' }).click()
  await expect(page.getByText('The test of the Build Break entries has not run yet.')).toBeVisible()
  await page.goto('/board?board=loading')
  await expect(page.getByText('Loading the board')).toBeAttached()
  await page.goto('/board?board=error')
  await expect(page.getByRole('alert')).toContainText('The board did not load.')
  await page.goto('/board')
  await page.getByRole('button', { name: 'Test your own app' }).click()
  await expect(page).toHaveURL('/')
})
