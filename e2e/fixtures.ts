// What the browser tests share. The app runs with the stand-in server (src/testing), so these tests
// prove what a visitor sees for a given server state. They prove nothing about Convex or Revyl.
import { expect, type Page } from '@playwright/test'

export const urlBox = (page: Page) => page.getByRole('textbox', { name: 'Link to your app' })
export const submit = (page: Page) => page.getByRole('button', { name: /Test on phones|Checking your link|Starting two phones/ })
export const heading = (page: Page, name: string) => expect(page.getByRole('heading', { name })).toBeVisible()
