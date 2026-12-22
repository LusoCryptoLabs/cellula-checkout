// The button script (button/pay-with-fiber.js) run in a page of its own: which windows it takes an
// answer from. The testnet wallet's old host sends a checkout on to app.testnet when it keeps no wallet,
// so the same window answers from there.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const SRC = readFileSync(new URL('../../../button/pay-with-fiber.js', import.meta.url), 'utf8')

/** A page that loaded the script from `src`; `post` sends a message as the browser would. */
function page(src: string) {
  const listeners: ((e: unknown) => void)[] = []
  const popup = { closed: false }
  const opened: string[] = []
  const window: Record<string, unknown> = {
    open: (url: string) => (opened.push(url), popup),
    addEventListener: (k: string, f: (e: unknown) => void) => k === 'message' && listeners.push(f),
    removeEventListener: (k: string, f: (e: unknown) => void) => {
      const i = listeners.indexOf(f)
      if (i >= 0) listeners.splice(i, 1)
    },
  }
  const document = { currentScript: { src, getAttribute: () => null }, readyState: 'complete', querySelectorAll: () => [], addEventListener() {}, visibilityState: 'visible' }
  runInNewContext(SRC, { window, document, navigator: { userAgent: 'Mozilla/5.0 (iPhone)' }, location: { origin: 'https://shop.example' }, URL, setInterval: () => 0, clearInterval() {}, setTimeout, Promise, Error })
  const payWithFiber = window.payWithFiber as (o: unknown) => Promise<{ status: string }>
  const post = (origin: string, source: unknown, data: unknown) => [...listeners].forEach((f) => f({ origin, source, data }))
  return { payWithFiber, post, popup, opened }
}

const PAID = { type: 'fiber-pay', version: 1, status: 'paid', payment_hash: '0x' + '11'.repeat(32), preimage: '0x' + '22'.repeat(32) }
const settled = (p: Promise<unknown>) => Promise.race([p.then(() => 'paid', () => 'failed'), new Promise((r) => setTimeout(() => r('waiting'), 50))])

test('the checkout opens on wallet.testnet and its answer is taken from app.testnet, where it moves', async () => {
  const p = page('https://testnet.cellula.id/pay-with-fiber.js')
  const paid = p.payWithFiber({ invoice: 'fibt1abc' })
  assert.match(p.opened[0]!, /^https:\/\/wallet\.testnet\.cellula\.id\/pay#fibt1abc\?origin=/)
  p.post('https://app.testnet.cellula.id', p.popup, PAID)
  assert.equal(await settled(paid), 'paid')
})

test('the old host still answers, and no other origin or window does', async () => {
  const p = page('https://testnet.cellula.id/pay-with-fiber.js')
  const paid = p.payWithFiber({ invoice: 'fibt1abc' })
  // control: another site, and another window of app.testnet, are not heard
  p.post('https://evil.example', p.popup, PAID)
  p.post('https://app.testnet.cellula.id', {}, PAID)
  p.post('https://wallet.evil.example', p.popup, PAID)
  assert.equal(await settled(paid), 'waiting')
  p.post('https://wallet.testnet.cellula.id', p.popup, PAID)
  assert.equal(await settled(paid), 'paid')
})

test('a checkout on another host takes no answer from an app. host', async () => {
  const p = page('https://app.cellula.id/pay-with-fiber.js')
  const paid = p.payWithFiber({ invoice: 'fibc1abc' })
  assert.match(p.opened[0]!, /^https:\/\/app\.cellula\.id\/pay#/)
  p.post('https://app.app.cellula.id', p.popup, PAID)
  assert.equal(await settled(paid), 'waiting')
  p.post('https://app.cellula.id', p.popup, PAID)
  assert.equal(await settled(paid), 'paid')
})
