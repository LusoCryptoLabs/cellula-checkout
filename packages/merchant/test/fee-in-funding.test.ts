import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rmSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { build } from 'esbuild'

// The vendored session (vendor/fiber-session), run here on the copy every app bundles.
// The opening fee paid in the funding: when /capacity says the LSP's lock (`opening_fee_lock`) and a
// fee is owed, the opening asks fnn for a fee output to that lock (funding_fee_output), the channel
// holds only what it spends and the reserve, no cell is given back in it, and nothing is left to pay
// by invoice. Without the lock, as before. Each with its control.

const out = fileURLToPath(new URL('./.fee-in-funding.bundle.mjs', import.meta.url))
await build({
  entryPoints: [fileURLToPath(new URL('../../../vendor/fiber-session/session.ts', import.meta.url))],
  outfile: out,
  bundle: true,
  format: 'esm',
  platform: 'node',
  external: ['@ckb-ccc/core', './signer/*'],
  logLevel: 'silent',
})
const { FiberSession, lspTerms } = await import(pathToFileURL(out).href)
rmSync(out, { force: true })

const CKB = 100_000_000n
const FEE = 823n * CKB
const hex = (n: bigint) => '0x' + n.toString(16)
const LOCK = { codeHash: '0x' + '11'.repeat(32), hashType: 'type', args: '0x' + '22'.repeat(20) }
const LSP_LOCK = { code_hash: '0x' + '9b'.repeat(32), hash_type: 'type', args: '0x' + 'a2'.repeat(20) }
const realFetch = globalThis.fetch
const answer = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })

/** A wallet; with `ownCells` one whose lock gives a cell back in its funding. */
function wallet(asked: unknown[], ownCells = false) {
  return {
    client: { getBalance: async () => 10_000n * CKB, getFeeRateStatistics: async () => ({ mean: 1000n, median: 1000n }), requestor: { request: async () => ({ min_fee_rate: '0x3e8' }) } },
    getRecommendedAddressObj: async () => ({ script: { ...LOCK, hash: () => '0x' + '44'.repeat(32) } }),
    fundingLockInfo: async () => ({ lock: LOCK, cellDeps: [], witnessLockLen: 65 }),
    ...(ownCells
      ? {
          fundingReturnedCells: async (o: unknown) => (asked.push(o), [{ out_point: { tx_hash: '0x' + '01'.repeat(32), index: '0x0' }, since: '0x0', data: '0x01' }]),
        }
      : {}),
  } as never
}

/** The request the session sends for a top-up of 40 CKB, the gateway answering `capacity`. */
async function requestFor(capacity: Record<string, unknown>, ownCells = false): Promise<{ params: Record<string, unknown>; cellsAsked: unknown[] }> {
  globalThis.fetch = (async () => answer(capacity)) as typeof fetch
  const values = new Map<string, string>()
  const store = { get: async (k: string) => values.get(k), set: async (k: string, v: string) => void values.set(k, v), remove: async () => {}, move: async () => {}, names: async () => [] }
  const host = { store, restart: () => {}, acquire: async () => ({ held: true, release() {} }), presence: { holdScreen: async () => {}, beacon: () => {} } }
  const s = new FiberSession(host, { gateway: 'https://g/lsp3', lockName: 'test:signer', lspPubkey: '02' + '33'.repeat(32), reserveCkb: 100n, spend: { min: 10n, max: 1000n, default: 40n }, ownerKey: () => 'owner' })
  const asked: Record<string, unknown>[] = []
  Object.assign(s, {
    start: async () => {},
    carryRents: async () => {},
    protect: async () => {},
    holdScreen: async () => {},
    signer: {
      status: async () => JSON.stringify({ channel_open_signer_material: { m: 1 } }),
      openChannel: async (params: string) => {
        asked.push(JSON.parse(params))
        throw new Error('wallet_cap_unknown: stop here, the request is all this test reads')
      },
    },
    lsp: async () => ({ channels: [] }),
  })
  s.state = { ...s.state, phase: 'running' }
  const cellsAsked: unknown[] = []
  await assert.rejects(s.open(wallet(cellsAsked, ownCells), 40n), /could not be read just now/)
  globalThis.fetch = realFetch
  assert.ok(asked.length >= 1, 'the opening was asked')
  return { params: asked[0]!, cellsAsked }
}

test('the terms say the lock the fee is paid to, and nothing that is not a script', async () => {
  globalThis.fetch = (async () => answer({ can_open: true, opening_fee: Number(FEE), opening_fee_lock: LSP_LOCK })) as typeof fetch
  assert.deepEqual((await lspTerms('https://g')).feeLock, LSP_LOCK)
  globalThis.fetch = (async () => answer({ can_open: true, opening_fee: Number(FEE) })) as typeof fetch
  assert.equal((await lspTerms('https://g')).feeLock, undefined, 'control: a gateway that takes the fee by invoice says none')
  for (const bad of [{ ...LSP_LOCK, code_hash: '0x12' }, { ...LSP_LOCK, hash_type: 'other' }, { ...LSP_LOCK, args: 'a2' }, 'lock', null]) {
    globalThis.fetch = (async () => answer({ can_open: true, opening_fee: Number(FEE), opening_fee_lock: bad })) as typeof fetch
    assert.equal((await lspTerms('https://g')).feeLock, undefined, `not a script: ${JSON.stringify(bad)}`)
  }
  globalThis.fetch = realFetch
})

test('a fee owed and the lock said: the fee is an output of the funding, the channel holds the spend and the reserve', async () => {
  const { params } = await requestFor({ can_open: true, opening_fee: Number(FEE), opening_fee_lock: LSP_LOCK })
  assert.deepEqual(params.funding_fee_output, { lock: LSP_LOCK, capacity: hex(FEE) })
  assert.equal(params.funding_amount, hex(140n * CKB))
})

test('control: no lock said, the fee goes in the channel and is paid from it, as before', async () => {
  const { params } = await requestFor({ can_open: true, opening_fee: Number(FEE) })
  assert.equal(params.funding_fee_output, undefined)
  assert.equal(params.funding_amount, hex((40n + 823n + 100n) * CKB))
})

test('no fee owed: no fee output, even with the lock said', async () => {
  const { params } = await requestFor({ can_open: true, opening_fee: 0, opening_fee_lock: LSP_LOCK })
  assert.equal(params.funding_fee_output, undefined)
  assert.equal(params.funding_amount, hex(140n * CKB))
})

test('a wallet that gives a cell back gives none when the funding pays the fee; with no fee owed it does', async () => {
  const withFee = await requestFor({ can_open: true, opening_fee: Number(FEE), opening_fee_lock: LSP_LOCK, side: 299 * 1e8 }, true)
  assert.equal(withFee.params.funding_lock_returned_cells, undefined)
  assert.equal(withFee.cellsAsked.length, 0)
  const noFee = await requestFor({ can_open: true, opening_fee: 0, opening_fee_lock: LSP_LOCK, side: 299 * 1e8 }, true)
  assert.equal((noFee.params.funding_lock_returned_cells as unknown[]).length, 1, 'control: the cell goes back when the funding pays no fee')
})
