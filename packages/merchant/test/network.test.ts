// The network option: testnet (LSP3) as before unless told, mainnet (Nucleus) when asked, and the
// opening fee's cap on mainnet in dollars, checked where the session itself checks it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { FiberConfig } from '../../../vendor/fiber-session/session.ts'
import { FEE_MOST, openingFeeMost } from '../../../vendor/fiber-session/fees.ts'
import { agentConfig, clientOf, lsp3Testnet, lspConfig, nucleusMainnet } from '../src/networks.ts'
import { LAB_GATEWAY, LSP3_NODE, networkOf, NUCLEUS_GATEWAY, NUCLEUS_NODE } from '../src/lsp3.ts'
import { ckbUsd } from '../src/price.ts'

const CKB = 100_000_000n
const SECP256K1 = '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8'
// The values a config carries, its functions left out.
const plain = (c: FiberConfig) => {
  const { ownerKey: _o, openingFeeCap, ...rest } = c
  return { ...rest, hasFeeCap: !!openingFeeCap }
}

test('testnet is the default, LSP3 with the dollar cap of mainnet', () => {
  const t = lsp3Testnet()
  assert.deepEqual(plain(t), {
    gateway: LAB_GATEWAY,
    lspPubkey: LSP3_NODE.pubkey,
    lspShutdown: { code_hash: SECP256K1, hash_type: 'type', args: LSP3_NODE.shutdownArgs },
    ckbNodes: ['https://testnet.ckb.dev/', 'https://testnet.ckbapp.dev/'],
    currency: 'Fibt',
    reserveCkb: 100n,
    spend: { min: 10n, max: 1000n, default: 10n },
    stepUpCkb: 1_000_000n,
    lockName: 'cellula-fiber-merchant:signer',
    invoiceDescription: 'Payment',
    item: 'payment',
    openingFeeMost: 2000n * CKB,
    hasFeeCap: true,
  })
  assert.equal(t.ownerKey('0xab'), 'cellula-fiber-merchant:0xab')
  assert.deepEqual(plain(lspConfig()), plain(t))
  assert.deepEqual(plain(lspConfig('testnet', 'https://lsp.example/lsp3')), plain(lsp3Testnet('https://lsp.example/lsp3')))
  assert.equal(networkOf(undefined), 'testnet')
  assert.equal(networkOf(''), 'testnet')
  assert.equal(clientOf().addressPrefix, 'ckt')
})

test('mainnet is Nucleus: its gateway, node, lock, currency and public mainnet nodes', () => {
  const m = nucleusMainnet()
  assert.equal(m.gateway, NUCLEUS_GATEWAY)
  assert.equal(NUCLEUS_GATEWAY, 'https://lsp.cellula.id/lsp')
  assert.equal(m.lspPubkey, '028928256136f27bf9471f901162c93f21c80efb9c2879ae5baae05e7a7438f3ca')
  assert.deepEqual(m.lspShutdown, { code_hash: SECP256K1, hash_type: 'type', args: '0x3732a8ae532e53a892a843bb4b52bbd6ba5e78ce' })
  assert.equal(NUCLEUS_NODE.shutdownArgs, m.lspShutdown.args)
  assert.equal(m.currency, 'Fibb')
  assert.deepEqual(m.ckbNodes, ['https://mainnet.ckb.dev/', 'https://mainnet.ckbapp.dev/'])
  assert.ok(m.ckbNodes.every((n) => /mainnet/.test(n)), 'the session tells the signer mainnet from these names')
  assert.equal(m.reserveCkb, 100n)
  assert.equal(m.openingFeeMost, 2000n * CKB, 'the cap while no price can be read')
  assert.equal(m.openingFeeCap?.most, 3, 'US$3')
  assert.equal(nucleusMainnet('https://lsp.example/lsp').gateway, 'https://lsp.example/lsp')
  assert.equal(lspConfig('mainnet').lspPubkey, NUCLEUS_NODE.pubkey)
  assert.equal(lspConfig('mainnet', undefined, { feeCapUsd: 5 }).openingFeeCap?.most, 5)
  assert.equal(clientOf('mainnet').addressPrefix, 'ckb')
  assert.throws(() => networkOf('devnet'), /testnet or mainnet, not devnet/)
  assert.throws(() => lspConfig('Mainnet' as 'mainnet'), /testnet or mainnet/)
})

test("the agent's config: the dollar cap on both networks", () => {
  const t = agentConfig()
  assert.equal(t.gateway, LAB_GATEWAY)
  assert.equal(t.currency, 'Fibt')
  assert.equal(t.openingFeeMost, 2000n * CKB)
  assert.equal(t.openingFeeCap?.most, 3)
  assert.equal(t.lockName, 'pay-with-fiber-agent:signer')
  assert.equal(t.ownerKey('0xab'), 'pay-with-fiber-agent:0xab')
  assert.deepEqual(t.spend, { min: 10n, max: 1000n, default: 20n })
  const m = agentConfig('mainnet')
  assert.equal(m.gateway, NUCLEUS_GATEWAY)
  assert.equal(m.currency, 'Fibb')
  assert.equal(m.openingFeeMost, 2000n * CKB)
  assert.equal(m.openingFeeCap?.most, 3)
  assert.equal(m.lockName, 'pay-with-fiber-agent:signer')
})

test('the price is read from its own source, and anything odd there is no price', async () => {
  const at = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch
  assert.equal(await ckbUsd('https://price.example', { fetch: at({ usd: 0.00081 }) })(), 0.00081)
  assert.equal(await ckbUsd('https://price.example', { fetch: at({ usd: 0 }) })(), null)
  assert.equal(await ckbUsd('https://price.example', { fetch: at({ usd: '0.1' }) })(), null)
  assert.equal(await ckbUsd('https://price.example', { fetch: at({ usd: 0.00081 }, 503) })(), null)
  const down = (async () => {
    throw new Error('offline')
  }) as unknown as typeof fetch
  assert.equal(await ckbUsd('https://price.example', { fetch: down })(), null)
})

// The check the session makes before an opening (session.ts open): the gateway's fee against
// openingFeeMost(config.openingFeeCap, config.openingFeeMost ?? FEE_MOST), as its feeMost() reads it.
// Past it nothing is spent.
async function accepts(config: FiberConfig, feeCkb: bigint): Promise<boolean> {
  const { most } = await openingFeeMost(config.openingFeeCap, config.openingFeeMost ?? FEE_MOST, 1_000)
  return !(feeCkb * CKB > most)
}
const priced = (price: number | null) => nucleusMainnet(undefined, { price: async () => price })

test("mainnet: Nucleus's fee of 1,235 CKB is accepted at today's price, and a fee over US$3 is refused", async () => {
  const m = priced(0.00081)
  assert.equal(await accepts(m, 1235n), true)
  // US$3 at 0.00081 is 3,703.7 CKB.
  assert.equal(await accepts(m, 3703n), true)
  assert.equal(await accepts(m, 3704n), false)
  assert.equal(await accepts(m, 5000n), false)
  // The cap is the person's: US$2 at the same price is 2,469.1 CKB.
  const two = nucleusMainnet(undefined, { feeCapUsd: 2, price: async () => 0.00081 })
  assert.equal(await accepts(two, 2469n), true)
  assert.equal(await accepts(two, 2470n), false)
})

test('mainnet with no price: 1,235 CKB still accepted, more than 2,000 refused', async () => {
  const m = priced(null)
  assert.equal(await accepts(m, 1235n), true)
  assert.equal(await accepts(m, 2000n), true)
  assert.equal(await accepts(m, 2001n), false)
  const slow = nucleusMainnet(undefined, { price: () => new Promise(() => {}) })
  assert.equal(await accepts(slow, 1235n), true, 'a price that never comes is no price')
  assert.equal(await accepts(slow, 2001n), false)
})

test('a price that lies never lifts the cap past 10,000 CKB', async () => {
  const m = priced(1e-9)
  assert.equal(await accepts(m, 10_000n), true)
  assert.equal(await accepts(m, 10_001n), false)
})

test('testnet takes the 1,235 CKB fee its LSP asks today, under the same dollar cap', async () => {
  const price = async () => 0.00081
  assert.equal(await accepts(agentConfig('testnet', undefined, { price }), 1235n), true)
  assert.equal(await accepts(lsp3Testnet(undefined, { price }), 1235n), true)
  assert.equal(await accepts(lsp3Testnet(undefined, { price }), 3704n), false, 'above US$3')
  // The control: the caps testnet had before (the agent's fixed 500 CKB, the session's own 1,000)
  // refuse the same fee, which is why a new testnet wallet could not open.
  const { openingFeeCap: _c, ...bare } = lsp3Testnet()
  assert.equal(await accepts({ ...bare, openingFeeMost: 500n * CKB }, 1235n), false)
  assert.equal(await accepts({ ...bare, openingFeeMost: undefined }, 1235n), false)
})
