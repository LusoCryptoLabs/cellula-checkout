// The links with keys go to a file of the owner's, never to the output. The control is the line the
// agent wrote before 2026-12-14, which the same check catches.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, statSync, writeFileSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { keepLinks } from '../src/links.ts'

const base = 'http://127.0.0.1:8281'
const leaks = (lines: string[], secrets: string[]) => lines.some((l) => secrets.some((s) => l.includes(s)))

test('control: the line written before carries the key', () => {
  const key = randomBytes(24).toString('hex')
  const before = [`your approvals page (keep this link to yourself, it is the page's key): ${base}/approvals/sign-in?key=${key}`]
  assert.equal(leaks(before, [key]), true)
})

test('the output says where the links are, never the keys; the file holds them', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-links-'))
  const key = randomBytes(24).toString('hex')
  const token = randomBytes(32).toString('hex')
  const phoneUrl = `https://testnet.cellula.id/agent#phone=${token}.ab`
  const lines: string[] = []
  const file = keepLinks({ dir, base, approvalKey: key, phoneUrl, log: (l) => lines.push(l) })
  assert.equal(leaks(lines, [key, token]), false)
  assert.ok(lines.some((l) => l.includes(file)))
  const kept = readFileSync(file, 'utf8')
  assert.ok(kept.includes(`${base}/approvals/sign-in?key=${key}`))
  assert.ok(kept.includes(phoneUrl))
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600)
})

test('a new start writes the new key over the old, and a loose file comes back to 600', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-links-'))
  const file = path.join(dir, 'links.txt')
  writeFileSync(file, 'old')
  if (process.platform !== 'win32') chmodSync(file, 0o644)
  const old = randomBytes(24).toString('hex')
  const fresh = randomBytes(24).toString('hex')
  keepLinks({ dir, base, approvalKey: old, log: () => {} })
  keepLinks({ dir, base, approvalKey: fresh, log: () => {} })
  const kept = readFileSync(file, 'utf8')
  assert.ok(kept.includes(fresh))
  assert.ok(!kept.includes(old))
  assert.ok(!kept.includes('phone page'))
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o777, 0o600)
})
