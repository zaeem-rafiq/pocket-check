// "Suggest three lines": every state of the row, and that the lines it fills can be edited and are sent.
import { expect, test, type Page } from '@playwright/test'
import { submit, urlBox } from './fixtures.ts'

const line = (page: Page, n: number) => page.getByRole('textbox', { name: `Must work, line ${n}` })
const button = (page: Page) => page.getByRole('button', { name: /Suggest|Reading your page/ })
/** The message area that screen readers hear. */
const said = (page: Page) => page.locator('#composer-message[aria-live="polite"]')

test('suggests three lines from the page, and says why when it cannot', async ({ page }) => {
  await page.goto('/')

  await test.step('no link', async () => {
    await expect(button(page)).toHaveAccessibleName('Suggest three lines from this page')
    await expect(button(page)).toBeDisabled()
    await expect(page.getByText('Paste a link first')).toBeVisible()
  })

  await test.step('ready', async () => {
    await urlBox(page).fill('https://slowread.example')
    await expect(button(page)).toBeEnabled()
    await expect(page.getByText('Paste a link first')).toHaveCount(0)
  })

  await test.step('reading, by keyboard', async () => {
    await button(page).focus()
    await page.keyboard.press('Enter')
    await expect(button(page)).toHaveAccessibleName('Reading your page')
    await expect(button(page)).toBeDisabled()
    await expect(button(page)).toBeFocused()
    await expect(page.getByText('About 10 seconds')).toBeVisible()
    await expect(said(page)).toHaveText('Reading your page.')
  })

  await test.step('suggested, over lines already typed', async () => {
    await urlBox(page).fill('https://my-app.example')
    await line(page, 1).fill('My own line')
    await button(page).click()
    await expect(line(page, 1)).toHaveValue('The Sign up button is visible without scrolling')
    await expect(line(page, 3)).toHaveValue('Adding the Cedar camp mug shows it in Your list')
    await expect(button(page)).toHaveAccessibleName('Suggest again')
    await expect(said(page)).toHaveText('Suggested from your page. Edit any line.')
    await line(page, 2).fill('The help page opens')
    await expect(page.getByText('Suggested from your page. Edit any line.')).toHaveCount(0)
  })

  await test.step('could not read', async () => {
    await urlBox(page).fill('https://unreadable.example')
    await expect(button(page)).toHaveAccessibleName('Suggest three lines from this page')
    await button(page).click()
    await expect(said(page)).toContainText('We could not read that page.Write your own lines, or try again in a minute.')
    await expect(urlBox(page)).not.toHaveAttribute('aria-invalid')
    await expect(line(page, 2)).toHaveValue('The help page opens')
  })

  await test.step('nothing found', async () => {
    await urlBox(page).fill('https://bare.example')
    await button(page).click()
    await expect(said(page)).toContainText(
      'We found nothing to suggest on that page. Write your own lines, or leave them empty to check the layout only.',
    )
  })

  await test.step('limit reached', async () => {
    await urlBox(page).fill('https://spent.example')
    await button(page).click()
    await expect(said(page)).toContainText('No more suggestions today. Write your own lines.')
  })

  await test.step('a refused link gets the usual advice', async () => {
    await urlBox(page).fill('latchbox.example')
    await button(page).click()
    await expect(said(page)).toContainText('The link must start with https://')
  })

  await test.step('a line typed while reading is kept', async () => {
    await urlBox(page).fill('https://my-app.example')
    await button(page).click()
    await expect(button(page)).toHaveAccessibleName('Reading your page')
    await line(page, 3).fill('My late line')
    await expect(button(page)).toHaveAccessibleName('Suggest again')
    await expect(line(page, 3)).toHaveValue('My late line')
  })

  await test.step('the suggested and edited lines are what gets sent', async () => {
    await urlBox(page).fill('https://busy.example')
    await button(page).click()
    await expect(button(page)).toHaveAccessibleName('Suggest again')
    await line(page, 2).fill('The help page opens')
    await submit(page).click()
    await expect(button(page)).toBeDisabled()
    await expect(page).toHaveURL('/r/flow')
    await expect(page.getByRole('row', { name: /The Sign up button is visible/ })).toBeVisible()
    await expect(page.getByRole('row', { name: /The help page opens/ })).toBeVisible()
    await expect(page.getByRole('row', { name: /Cedar camp mug/ })).toBeVisible()
  })
})
