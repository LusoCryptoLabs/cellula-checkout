# Fiber session, vendored

The Fiber session the Cellula wallet runs, copied here so the merchant kit and the agent build on
their own. The kit imports it by relative path. It is the LSP3 line of the session: its saved state
is `channel3.json`, and a state saved by an older line is not read (`packages/merchant/src/lsp3.ts`).

- Sources: browser.ts, delay.ts, fees.ts, funding.ts, history.ts, host.ts, idb.ts, index.ts,
  keeper.ts, node.ts, opening.ts, recovery-file.ts, session.ts, stepup.ts, terms.ts, vault.ts.
  Copied on 2026-12-14 from the session the wallet runs (cellula-fiber `36645fc0`, private).
- `signer/`: the channel signer, compiled (below), and `cellula_lsp_signer.d.ts`, its interface.

## The opening fee in the funding

When the LSP's gateway names its own lock in `/capacity` (`opening_fee_lock`) and the wallet owes an
opening fee, the session asks for the fee as an output of the funding to that lock
(`funding_fee_output`), beside the channel. The channel then holds only what the wallet puts in to
spend and the reserve, and no fee invoice follows. The signer checks that output: the lock and the
amount asked, no type, no data, and counts it in what leaves the wallet. A gateway that does not
name the lock gets the opening as before, with the fee paid by invoice once the channel is ready.

## The channel signer

The session signs every channel step with a signer compiled to WebAssembly: the tenant signer of
Fiber's LSP SDK (`fiber-lsp-sdk`, from nervosnetwork/fiber, which took the LSP work in pull request
1623) with the wallet's own rules on top. Its source is not in this repository. The build is, so
the kit runs as it is:

| File | sha256 |
| --- | --- |
| `signer/cellula_lsp_signer_bg.wasm` | `fb3281baf9fa8b46fd25a0d72929dd92dc4ff2c0b302a187005b0e981293f898` |
| `signer/cellula_lsp_signer.js` | `f962b349fd5bbe019bb9e62665ff571d40c028d9b2113505307e0c63b653c214` |

It is the build the Cellula wallet runs on testnet since 2026-12-14. Built from:

- the signer's source at `48b9e63d` (LusoCryptoLabs, private)
- the Fiber crates at `f63c1a1f80cf9f2570159b804984badafde80b55`, a branch of Fiber's LSP line
  with our commits on top (LusoCryptoLabs, private)
- rustc 1.96.0, target `wasm32-unknown-unknown`, wasm-bindgen 0.2.125 (`--target web`), clang
  18.1.3, on Ubuntu 24.04. Built twice from an empty target directory: the same bytes both times.

To check a copy: `sha256sum vendor/fiber-session/signer/*`.

`npm run build` copies the two files into each bundle's `dist/signer/`, where the bundle loads them
at run time. The type check and the tests do not load the signer: the session is replaced by fakes.

The signer is MIT, as this repository is. It links Fiber's crates (MIT, Copyright (c) 2024-2026
Nervos Foundation) and other crates under permissive licences; their notices are in
`signer/THIRD-PARTY.md`.
