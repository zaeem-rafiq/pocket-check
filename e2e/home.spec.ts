import { expect, test } from '@playwright/test'

test('shows the product name', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Pocket Check' })).toBeVisible()
})
