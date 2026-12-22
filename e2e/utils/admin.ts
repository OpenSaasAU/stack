import type { Page } from '@playwright/test'

export async function chooseStatus(page: Page, status: 'Draft' | 'Published') {
  await page.getByRole('radiogroup', { name: 'Status' }).getByText(status).click()
}
