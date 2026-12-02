import type { Page } from '@playwright/test'

export async function submitAndAwaitServerAction(
  page: Page,
  selector = 'button[type="submit"]',
): Promise<void> {
  const response = page.waitForResponse(
    (candidate) =>
      candidate.request().method() === 'POST' &&
      candidate.request().headers()['next-action'] !== undefined,
  )
  await page.click(selector)
  await response
}
