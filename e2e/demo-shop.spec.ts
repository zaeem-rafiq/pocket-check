// The demo shop is faulty on purpose, so it is left out of widths.spec.ts and checked here instead.
import { expect, test } from '@playwright/test'
import { MIN_TARGET_PX, VIEWPORT_WIDTH, measureLayoutInPage } from '../convex/lib/layout.ts'

test.use({ viewport: { width: VIEWPORT_WIDTH, height: 844 } })

test('has its three deliberate faults and two things that work', async ({ page, browser }) => {
  const measure = () => page.evaluate(measureLayoutInPage, MIN_TARGET_PX)
  await page.goto('/demo-shop')
  await expect(page.getByText('Demo page with deliberate faults, made for testing Pocket Check.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Sign up' })).toBeInViewport({ ratio: 1 })
  // Faults 2 and 3: the banner is 430 px after a 16 px margin, and three buttons are 28 px.
  const faults = { sidewaysPx: 56, smallTargets: 3 }
  expect(await measure()).toEqual(faults)

  // Fault 1: the menu opens, and no link on the page leads to pricing.
  await page.getByRole('button', { name: 'Menu' }).click()
  const menu = page.getByRole('navigation', { name: 'Shop menu' })
  await expect(menu.getByRole('link')).toHaveText(['Products', 'About', 'Contact'])
  await expect(page.getByRole('link', { name: /pric/i })).toHaveCount(0)
  expect(await measure()).toEqual(faults)

  const list = page.getByRole('region', { name: 'Your list' })
  await expect(list).toContainText('Nothing on your list yet.')
  await page.getByRole('button', { name: 'Add to list: Trail notebook' }).click()
  await expect(list.getByRole('listitem')).toHaveText(['Trail notebook'])
  expect(await measure()).toEqual(faults)

  // A phone browser reads the viewport tag, which a plain narrow window ignores. Same numbers there.
  const phone = await browser.newPage({ viewport: { width: VIEWPORT_WIDTH, height: 844 }, isMobile: true, hasTouch: true })
  await phone.goto('/demo-shop')
  await expect(phone.getByRole('button', { name: 'Sign up' })).toBeInViewport({ ratio: 1 })
  await expect.poll(() => phone.evaluate(measureLayoutInPage, MIN_TARGET_PX)).toEqual(faults)
  await phone.close()
})
