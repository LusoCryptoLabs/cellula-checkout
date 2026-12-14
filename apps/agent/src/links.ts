// The person's links, the approvals page's sign-in and the phone page, each carry a key. They go to
// a file in the agent's folder, readable by its owner alone, never to the output: a service manager
// keeps the output in its journal, where anyone who reads the logs had the page (2026-12-14).

import { chmodSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export const LINKS_FILE = 'links.txt'

/** Writes the links over the last start's, its owner's alone, and says where, without them. */
export function keepLinks(o: { dir: string; base: string; approvalKey: string; phoneUrl?: string; log: (line: string) => void; platform?: string }): string {
  const file = path.join(o.dir, LINKS_FILE)
  const lines = [`approvals page: ${o.base}/approvals/sign-in?key=${o.approvalKey}`]
  if (o.phoneUrl) lines.push(`phone page: ${o.phoneUrl}`)
  // Made again, not written over: a file kept from before keeps its mode.
  rmSync(file, { force: true })
  writeFileSync(file, `${lines.join('\n')}\n`, { mode: 0o600 })
  // On Windows the folder's access list, set at start (private-dir.ts), is what keeps it.
  if ((o.platform ?? process.platform) !== 'win32') chmodSync(file, 0o600)
  o.log(`your approvals page is up on ${o.base}/approvals; its sign-in link, the page's key, made fresh at this start, is in ${file} (yours alone)`)
  if (o.phoneUrl) o.log(`your phone page's link is in ${file} too: keep it on your phone`)
  return file
}
