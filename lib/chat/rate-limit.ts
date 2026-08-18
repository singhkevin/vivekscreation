type Bucket = {
  count: number
  resetAt: number
}

const WINDOW_MS = 10 * 60 * 1000
const MAX_PER_WINDOW = 30

const buckets = new Map<string, Bucket>()

function prune(now: number): void {
  if (buckets.size < 500) return
  for (const [key, bucket] of Array.from(buckets.entries())) {
    if (bucket.resetAt <= now) buckets.delete(key)
  }
}

export function checkRateLimit(key: string): { ok: boolean; retryAfterSec: number } {
  const now = Date.now()
  prune(now)
  const existing = buckets.get(key)

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS })
    return { ok: true, retryAfterSec: 0 }
  }

  if (existing.count >= MAX_PER_WINDOW) {
    return { ok: false, retryAfterSec: Math.ceil((existing.resetAt - now) / 1000) }
  }

  existing.count += 1
  return { ok: true, retryAfterSec: 0 }
}