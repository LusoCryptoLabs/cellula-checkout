// The most a payment from this channel may spend in routing fees: 0.3% of the amount, rounded up,
// in the payment's own unit. The payer pays the whole of it: the LSP is its trampoline and keeps
// what the route after it does not take. The node caps a payment at 0.5% by itself (fnn's
// max_fee_rate default), so a cap of 1% paid 0.5%; 0.3% is our sending fee.
// There is no fixed part any more: 0.01 CKB on top made a payment under a few hundred CKB pay up to
// the node's 0.5%. The LSP's node asks 0.1% to forward (tlc_fee_proportional_millionths 1000) and
// the hub 0.1% more on an outside payment: both fit.
const PER_THOUSAND = 3n

/** The same for a token (`decimals` is kept for the callers): 0.3% of the amount in its smallest
 * unit, rounded up, so any payment can pay a fee at all. */
export function feeCap(amount: bigint, _decimals = 8): bigint {
  if (amount <= 0n) return 0n
  return (amount * PER_THOUSAND + 999n) / 1000n
}

// The opening fee's cap. The LSP's fee is set in money (a dollar, at the gateway's own
// price), so a cap fixed in CKB refuses an honest fee once the price falls: 1,000 CKB was under a
// dollar on 2026-11-24. The cap is money too, at a price the app reads by itself, never one the
// gateway says: it is the gateway this cap is there against.
const CKB = 100_000_000n
/** The cap where no price can be read, in shannons: the cap as it was while it was fixed in CKB. */
export const FEE_MOST = 1000n * CKB
/** The cap in money where the app names none: 3 of the currency its price is in (US$3). */
export const FEE_CAP_MONEY = 3
/** No price makes the cap more than this, in shannons: a price read wrong, or a feed that lies,
 * costs this much at the very most. */
export const FEE_CEILING = 10_000n * CKB
// How long an opening waits for the price before it goes on without one.
const PRICE_WAIT_MS = 5_000

export type OpeningFeeCap = {
  /** How much, in the currency `price` is in (FEE_CAP_MONEY when unset). */
  most?: number
  /** What one CKB is worth in that currency, now or as last kept; null when it cannot be said. Read
   * from a source of the app's own, never from the LSP's gateway. */
  price: () => Promise<number | null | undefined>
  /** The hard ceiling in shannons (FEE_CEILING when unset). */
  ceiling?: bigint
}

/** The most an opening fee may be, in shannons. With no `cap` it is `fallback`, a fixed amount, as
 * before. With one it is the cap's money at the cap's price, never over its ceiling; and when the
 * price cannot be read (it fails, takes too long, or is no positive number) it is `fallback` again,
 * within the ceiling: an opening is never refused for want of a price, only held to the smaller,
 * fixed cap. `priced` says which. */
export async function openingFeeMost(cap: OpeningFeeCap | undefined, fallback: bigint = FEE_MOST, waitMs = PRICE_WAIT_MS): Promise<{ most: bigint; priced: boolean }> {
  if (!cap) return { most: fallback, priced: false }
  const ceiling = cap.ceiling ?? FEE_CEILING
  const within = (v: bigint) => (v > ceiling ? ceiling : v)
  let timer: ReturnType<typeof setTimeout> | undefined
  const price = await Promise.race([
    Promise.resolve()
      .then(() => cap.price())
      .catch(() => null),
    new Promise<null>((r) => (timer = setTimeout(() => r(null), waitMs))),
  ])
  clearTimeout(timer)
  const money = cap.most ?? FEE_CAP_MONEY
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0 || !Number.isFinite(money) || money <= 0) return { most: within(fallback), priced: false }
  const shannons = Math.floor((money / price) * 1e8)
  return { most: Number.isSafeInteger(shannons) ? within(BigInt(shannons)) : ceiling, priced: true }
}

/** The most a fee invoice may ask of a channel whose opening agreed `agreed`: a tenth more, as the
 * gateway fixes the fee at the funding, at a price that may have moved since the page was told;
 * within `most`, the cap now, though never under what was agreed. */
export function feeInvoiceMost(agreed: bigint, most: bigint): bigint {
  const slack = agreed + agreed / 10n
  return slack <= most ? slack : agreed > most ? agreed : most
}
