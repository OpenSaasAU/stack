import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  batchProcess,
  RateLimiter,
  ProcessingQueue,
  type BatchProgress,
  type BatchError,
} from './batch.js'
import type { EmbeddingProvider } from '../providers/types.js'

function createMockProvider(delayMs: number = 0): EmbeddingProvider {
  return {
    type: 'mock',
    model: 'mock-model',
    dimensions: 3,
    embed: vi.fn(async (text: string) => {
      if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
      return [text.length / 10, text.length / 20, text.length / 30]
    }),
    embedBatch: vi.fn(async (texts: string[]) => {
      if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
      return texts.map((text) => [text.length / 10, text.length / 20, text.length / 30])
    }),
  }
}

describe('batchProcess', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should process all texts successfully', async () => {
    const provider = createMockProvider()
    const texts = ['Text 1', 'Text 2', 'Text 3']

    const result = await batchProcess({
      provider,
      texts,
      batchSize: 2,
    })

    expect(result.embeddings).toHaveLength(3)
    expect(result.failed).toHaveLength(0)
    expect(result.stats.successful).toBe(3)
    expect(result.stats.failed).toBe(0)
  })

  it('should respect batch size', async () => {
    const provider = createMockProvider()
    const texts = Array(10).fill('Test')

    await batchProcess({
      provider,
      texts,
      batchSize: 3,
    })

    expect(provider.embedBatch).toHaveBeenCalledTimes(4)
  })

  it('should report progress', async () => {
    const provider = createMockProvider()
    const texts = Array(10).fill('Test')
    const progressCalls: BatchProgress[] = []

    await batchProcess({
      provider,
      texts,
      batchSize: 3,
      onProgress: (progress) => {
        progressCalls.push(progress)
      },
    })

    expect(progressCalls.length).toBeGreaterThan(0)

    const lastProgress = progressCalls[progressCalls.length - 1]
    expect(lastProgress.processed).toBe(10)
    expect(lastProgress.total).toBe(10)
    expect(lastProgress.percentage).toBe(100)
  })

  it('should handle errors with error callback', async () => {
    const provider = createMockProvider()
    provider.embedBatch = vi.fn().mockRejectedValue(new Error('API Error'))

    const texts = ['Text 1', 'Text 2']
    const errors: BatchError[] = []

    const result = await batchProcess({
      provider,
      texts,
      batchSize: 1,
      maxRetries: 0,
      onError: (error) => {
        errors.push(error)
      },
    })

    expect(errors.length).toBeGreaterThan(0)
    expect(result.failed.length).toBe(2)
    expect(result.stats.failed).toBe(2)
  })

  it('should keep embeddings aligned to texts when a batch fails', async () => {
    const provider = createMockProvider()
    provider.embedBatch = vi.fn().mockImplementation(async (batch: string[]) => {
      if (batch.includes('bad')) throw new Error('boom')
      return batch.map((t) => [t.length])
    })

    const result = await batchProcess({
      provider,
      texts: ['a', 'bad', 'ccc'],
      batchSize: 1,
      maxRetries: 0,
      retryDelay: 0,
      onError: () => {},
    })

    expect(result.embeddings.map((e) => e?.vector ?? null)).toEqual([[1], null, [3]])
    expect(result.failed.map((f) => f.text)).toEqual(['bad'])
    expect(result.stats.successful).toBe(2)
  })

  it('should treat a short provider response as a batch failure', async () => {
    const provider = createMockProvider()
    provider.embedBatch = vi.fn().mockResolvedValue([[1]])

    const result = await batchProcess({
      provider,
      texts: ['a', 'b'],
      batchSize: 2,
      maxRetries: 0,
      retryDelay: 0,
      onError: () => {},
    })

    expect(result.embeddings).toEqual([null, null])
    expect(result.failed).toHaveLength(2)
  })

  it('should not pad embeddings when onProgress throws', async () => {
    const provider = createMockProvider()

    await expect(
      batchProcess({
        provider,
        texts: ['a', 'b'],
        batchSize: 1,
        rateLimit: 6000,
        onProgress: () => {
          throw new Error('progress boom')
        },
        onError: () => {},
      }),
    ).rejects.toThrow('progress boom')
  })

  it('should throw error without error callback', async () => {
    const provider = createMockProvider()
    provider.embedBatch = vi.fn().mockRejectedValue(new Error('API Error'))

    const texts = ['Text 1']

    await expect(
      batchProcess({
        provider,
        texts,
        batchSize: 1,
        maxRetries: 0,
      }),
    ).rejects.toThrow('API Error')
  })

  it('should retry failed batches', async () => {
    const provider = createMockProvider()
    let callCount = 0

    provider.embedBatch = vi.fn().mockImplementation(async () => {
      callCount++
      if (callCount < 3) {
        throw new Error('Temporary error')
      }
      return [[1, 2, 3]]
    })

    const result = await batchProcess({
      provider,
      texts: ['Test'],
      batchSize: 1,
      maxRetries: 3,
      retryDelay: 10,
    })

    expect(result.embeddings).toHaveLength(1)
    expect(provider.embedBatch).toHaveBeenCalledTimes(3)
  })

  it('should track duration', async () => {
    const provider = createMockProvider(10)
    const texts = ['Text 1', 'Text 2']

    const result = await batchProcess({
      provider,
      texts,
      batchSize: 1,
      rateLimit: 1000,
    })

    expect(result.stats.duration).toBeGreaterThan(0)
  })

  it('should include source hash in embeddings', async () => {
    const provider = createMockProvider()
    const texts = ['Text 1']

    const result = await batchProcess({
      provider,
      texts,
      includeSourceHash: true,
    })

    expect(result.embeddings[0]?.metadata.sourceHash).toBeDefined()
  })
})

describe('RateLimiter', () => {
  it('should allow requests under rate limit', async () => {
    const limiter = new RateLimiter(100)
    const setTimeoutSpy = vi.spyOn(global, 'setTimeout')

    try {
      await limiter.waitForSlot()
      await limiter.waitForSlot()
      await limiter.waitForSlot()

      expect(setTimeoutSpy).not.toHaveBeenCalled()
    } finally {
      setTimeoutSpy.mockRestore()
    }
  })

  it('should throttle requests exceeding rate limit', { timeout: 70000 }, async () => {
    const limiter = new RateLimiter(2)

    const results: number[] = []

    for (let i = 0; i < 3; i++) {
      await limiter.waitForSlot()
      results.push(Date.now())
    }

    const delay1 = results[1] - results[0]
    const delay2 = results[2] - results[1]

    expect(delay1).toBeLessThan(1000)
    expect(delay2).toBeGreaterThan(100)
  })

  it('should execute function with rate limiting', async () => {
    const limiter = new RateLimiter(100)

    const result = await limiter.execute(async () => {
      return 'success'
    })

    expect(result).toBe('success')
  })

  it('should handle errors in executed function', async () => {
    const limiter = new RateLimiter(100)

    await expect(
      limiter.execute(async () => {
        throw new Error('Test error')
      }),
    ).rejects.toThrow('Test error')
  })
})

describe('ProcessingQueue', () => {
  it('should process items sequentially with concurrency 1', async () => {
    const processed: number[] = []
    const concurrency = 1
    const queue = new ProcessingQueue(async (item: number) => {
      processed.push(item)
      await new Promise((resolve) => setTimeout(resolve, 10))
      return item * 2
    }, concurrency)

    const promises = [queue.add(1), queue.add(2), queue.add(3)]

    const results = await Promise.all(promises)

    expect(results).toEqual([2, 4, 6])
    expect(processed).toEqual([1, 2, 3])
  })

  it('should process items concurrently with concurrency > 1', async () => {
    let inFlight = 0
    let peakInFlight = 0
    const concurrency = 3

    const queue = new ProcessingQueue(async (item: number) => {
      inFlight++
      peakInFlight = Math.max(peakInFlight, inFlight)
      await new Promise((resolve) => setTimeout(resolve, 10))
      inFlight--
      return item * 2
    }, concurrency)

    const results = await queue.addBatch([1, 2, 3, 4, 5])

    expect(results).toEqual([2, 4, 6, 8, 10])

    expect(peakInFlight).toBe(3)
  })

  it('should track queue size', async () => {
    const queue = new ProcessingQueue(async (item: number) => {
      await new Promise((resolve) => setTimeout(resolve, 50))
      return item
    }, 1)

    queue.add(1)
    queue.add(2)
    queue.add(3)

    expect(queue.size).toBeGreaterThan(0)
  })

  it('should track active count', async () => {
    let entered = 0
    let notifyEntered: () => void = () => {}
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const queue = new ProcessingQueue(async (item: number) => {
      entered++
      if (entered === 2) notifyEntered()
      await gate
      return item
    }, 2)

    const twoEntered = new Promise<void>((resolve) => {
      notifyEntered = resolve
    })
    const promise1 = queue.add(1)
    const promise2 = queue.add(2)
    const promise3 = queue.add(3)

    await twoEntered

    expect(queue.activeCount).toBe(2)

    release()
    await Promise.all([promise1, promise2, promise3])
  })

  it('should handle errors in processor', async () => {
    const queue = new ProcessingQueue(async (item: number) => {
      if (item === 2) {
        throw new Error('Processing error')
      }
      return item * 2
    }, 1)

    const result1 = await queue.add(1)
    expect(result1).toBe(2)

    await expect(queue.add(2)).rejects.toThrow('Processing error')

    const result3 = await queue.add(3)
    expect(result3).toBe(6)
  })

  it('should process empty batch', async () => {
    const queue = new ProcessingQueue(async (item: number) => item * 2, 1)

    const results = await queue.addBatch([])

    expect(results).toEqual([])
  })
})
