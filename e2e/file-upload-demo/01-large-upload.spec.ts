import { deflateSync } from 'node:zlib'
import { randomBytes } from 'node:crypto'
import { test, expect } from '@playwright/test'

const BASE_URL = 'http://localhost:3006'

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

function noisePng(side: number): Buffer {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(side, 0)
  header.writeUInt32BE(side, 4)
  header[8] = 8
  header[9] = 2
  const rowLength = side * 3 + 1
  const raw = Buffer.alloc(rowLength * side)
  for (let y = 0; y < side; y++) randomBytes(side * 3).copy(raw, y * rowLength + 1)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 0 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

test.describe('file-upload-demo uploads over 1 MB', () => {
  test('a 2 MB avatar uploads through the admin create form', async ({ page }) => {
    const image = noisePng(900)
    expect(image.length).toBeGreaterThan(2 * 1024 * 1024)

    await page.goto(`${BASE_URL}/admin/user/create`)
    await page.getByLabel('Name').fill('Large Upload')
    await page.getByLabel('Email').fill(`large-${Date.now()}@example.com`)
    await page.getByLabel('Profile Picture', { exact: true }).setInputFiles({
      name: 'big.png',
      mimeType: 'image/png',
      buffer: image,
    })
    await page.getByRole('button', { name: /create/i }).click()

    await expect(page).toHaveURL(/\/admin\/user(\/|$)/, { timeout: 30000 })
    await expect(page.locator('text=Body exceeded')).toHaveCount(0)
  })

  test('an image over the field limit gets a field error before upload', async ({ page }) => {
    await page.goto(`${BASE_URL}/admin/user/create`)
    await page.getByLabel('Profile Picture', { exact: true }).setInputFiles({
      name: 'huge.png',
      mimeType: 'image/png',
      buffer: Buffer.alloc(6 * 1024 * 1024),
    })
    await expect(page.getByText(/too large/i)).toBeVisible()
  })
})
