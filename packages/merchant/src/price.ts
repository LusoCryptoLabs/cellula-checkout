// What one CKB is worth in US dollars, for the opening fee's cap on mainnet (fees.ts openingFeeMost):
// read from a source of the kit's own, never from the LSP's gateway. Null when it cannot be said;
// the cap then falls back to a fixed amount in CKB.

import { PRICE_URL } from './lsp3.ts'

/** A reader of the CKB price in US dollars at `url` (`{"usd": 0.0008}`), with its own timeout. */
export function ckbUsd(url = PRICE_URL, o: { fetch?: typeof fetch; timeoutMs?: number } = {}): () => Promise<number | null> {
  const f = o.fetch ?? fetch
  return async () => {
    try {
      const r = await f(url, { signal: AbortSignal.timeout(o.timeoutMs ?? 4_000), headers: { accept: 'application/json' } })
      if (!r.ok) return null
      const body = (await r.json()) as { usd?: unknown }
      const usd = typeof body?.usd === 'number' ? body.usd : Number.NaN
      return Number.isFinite(usd) && usd > 0 ? usd : null
    } catch {
      return null
    }
  }
}
