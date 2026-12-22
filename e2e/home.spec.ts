import { expect, test } from '@playwright/test'
import { heading, submit, urlBox } from './fixtures.ts'

test('shows the product name', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Pocket Check' })).toBeVisible()
  await heading(page, 'Does your app work on a phone?')
  // The examples are hints only: the box is empty, so nothing is sent unless the visitor writes it.
  await expect(page.getByRole('textbox', { name: 'Must work, line 1' })).toHaveValue('')
  await expect(page.getByRole('textbox', { name: 'Must work, line 1' })).toHaveAttribute(
    'placeholder',
    'For example: The sign-up button is visible without scrolling',
  )
  await expect(submit(page)).toBeDisabled()
  await expect(page.getByText('Paste a link to start.')).toBeVisible()
  await expect(page.getByText('Example illustration, not a real result')).toBeVisible()
  // No board measurement yet, so no statistic is shown.
  await expect(page.getByText('have a tap target under 44 px')).toHaveCount(0)
})

test('shows a real featured report and the board figure when they exist', async ({ page }) => {
  await page.goto('/?featured=1&board=data')
  await expect(page.getByText('A real report: latchbox.example')).toBeVisible()
  await expect(page.getByText('Example illustration')).toHaveCount(0)
  await expect(page.getByText('2 / 6')).toBeVisible()
})

test('explains why a link is refused', async ({ page }) => {
  await page.goto('/')
  await urlBox(page).fill('latchbox.example')
  await urlBox(page).press('Enter')
  await expect(page.getByText('The link must start with https://')).toBeVisible()
  await expect(page.getByText('Did you mean https://latchbox.example?')).toBeVisible()

  await urlBox(page).fill('https://capped.example')
  await submit(page).click()
  await expect(page.getByText("Today's test runs are used up.")).toBeVisible()
  await expect(page.getByText('Saved reports stay visible.')).toBeVisible()

  const first = page.getByRole('textbox', { name: 'Must work, line 1' })
  await first.fill('The {{name}} appears')
  await urlBox(page).fill('https://my-app.example')
  await submit(page).click()
  await expect(page.getByText('A line cannot contain {{ or }}.')).toBeVisible()
  await first.fill('')

  await urlBox(page).fill('https://noanswer.example')
  await submit(page).click()
  await expect(page.getByText('The site did not answer within 20 seconds.')).toBeVisible()
  await expect(page).toHaveURL('/')
  await expect(submit(page)).toBeEnabled()
})

test('waits in line, then opens the run by itself', async ({ page }) => {
  await page.goto('/')
  await urlBox(page).fill('https://busy.example')
  await submit(page).click()
  await expect(page.getByText('You are number 2 in line. This page starts your run by itself.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Starting two phones' })).toBeDisabled()
  await expect(page).toHaveURL('/r/flow')
  await expect(page.getByText('Starting phones')).toBeVisible()
})

test('takes a visitor from a link to the report, by keyboard', async ({ page }) => {
  await page.goto('/')
  await urlBox(page).focus()
  await page.keyboard.type('https://my-app.example')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/r/flow')
  await heading(page, '1 of 3 fails on Android')
})

test('points to the run that is already in progress', async ({ page }) => {
  await page.goto('/')
  await urlBox(page).fill('https://already.example')
  await submit(page).click()
  await page.getByRole('link', { name: 'Open your run' }).click()
  await expect(page).toHaveURL('/r/live')
})
