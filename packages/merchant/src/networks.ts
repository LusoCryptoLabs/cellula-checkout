// Each network's LSP as a session config, the key's client, and the agent's settings on it: LSP3 on
// testnet (the default), Nucleus on mainnet. Kept apart from start.ts so a test or a script can read
// them without loading the session.

import { ccc } from '@ckb-ccc/core'
import type { FiberConfig } from '../../../vendor/fiber-session/session.ts'
import { LAB_GATEWAY, LSP3_NODE, MAINNET_CKB_NODES, networkOf, NUCLEUS_GATEWAY, NUCLEUS_NODE, OPENING_FEE_CAP_USD, OPENING_FEE_NO_PRICE_CKB, RESERVE_CKB, type Network } from './lsp3.ts'
import { ckbUsd } from './price.ts'

// The secp256k1 lock's code hash, the same on both networks: the LSP's share of a close goes to it.
const SECP256K1 = '0x9bd7e06f3ecf4be0f2fcd2188b23f1b9fcc88e5d4b65a8637b17723bbda3cce8'

/** LSP3 on testnet, as the Cellula wallet uses it. Its opening fee is set in dollars too, so the
 * cap is the same as on mainnet: US$3 at the kit's own price, 2,000 CKB while no price can be read. */
export function lsp3Testnet(gateway = LAB_GATEWAY, o: NucleusOptions = {}): FiberConfig {
  return {
    gateway,
    lspPubkey: LSP3_NODE.pubkey,
    lspShutdown: { code_hash: SECP256K1, hash_type: 'type', args: LSP3_NODE.shutdownArgs },
    ckbNodes: ['https://testnet.ckb.dev/', 'https://testnet.ckbapp.dev/'],
    currency: 'Fibt',
    reserveCkb: BigInt(RESERVE_CKB),
    spend: { min: 10n, max: 1000n, default: 10n },
    // A server signs without a person to ask: the step-up never applies.
    stepUpCkb: 1_000_000n,
    // Kept as they are: a shop's channel was opened under these names.
    ownerKey: (lockHash) => `cellula-fiber-merchant:${lockHash}`,
    lockName: 'cellula-fiber-merchant:signer',
    invoiceDescription: 'Payment',
    item: 'payment',
    openingFeeMost: BigInt(OPENING_FEE_NO_PRICE_CKB) * 100_000_000n,
    openingFeeCap: { most: o.feeCapUsd ?? OPENING_FEE_CAP_USD, price: o.price ?? ckbUsd() },
  }
}

export type NucleusOptions = {
  /** The most the opening fee may be, in US dollars at the price `price` reads (3 unless told). */
  feeCapUsd?: number
  /** What one CKB is worth in US dollars now, null when it cannot be said: read from PRICE_URL
   * unless told, never from the LSP's gateway. */
  price?: () => Promise<number | null | undefined>
}

/** Nucleus on mainnet. Its opening fee is set in dollars (US$1 at its own price), so the cap is in
 * dollars too, at a price the kit reads by itself: US$3 unless told, 2,000 CKB while no price can
 * be read, never more than 10,000 CKB (fees.ts FEE_CEILING). */
export function nucleusMainnet(gateway = NUCLEUS_GATEWAY, o: NucleusOptions = {}): FiberConfig {
  return {
    ...lsp3Testnet(gateway, o),
    lspPubkey: NUCLEUS_NODE.pubkey,
    lspShutdown: { code_hash: SECP256K1, hash_type: 'type', args: NUCLEUS_NODE.shutdownArgs },
    ckbNodes: [...MAINNET_CKB_NODES],
    currency: 'Fibb',
    openingFeeMost: BigInt(OPENING_FEE_NO_PRICE_CKB) * 100_000_000n,
    openingFeeCap: { most: o.feeCapUsd ?? OPENING_FEE_CAP_USD, price: o.price ?? ckbUsd() },
  }
}

/** The LSP of a network: LSP3 on testnet, Nucleus on mainnet. */
export function lspConfig(network: Network = 'testnet', gateway?: string, o: NucleusOptions = {}): FiberConfig {
  return networkOf(network) === 'mainnet' ? nucleusMainnet(gateway, o) : lsp3Testnet(gateway, o)
}

/** A public CKB client of a network, for the key that funds a channel. */
export function clientOf(network: Network = 'testnet'): ccc.Client {
  return networkOf(network) === 'mainnet' ? new ccc.ClientPublicMainnet() : new ccc.ClientPublicTestnet()
}

/** The agent's session settings on a network: the network's LSP, under the agent's own names. */
export function agentConfig(network: Network = 'testnet', gateway?: string, nucleus?: NucleusOptions): FiberConfig {
  const net = networkOf(network)
  return {
    ...lspConfig(net, gateway, nucleus),
    ownerKey: (lockHash: string) => `pay-with-fiber-agent:${lockHash}`,
    lockName: 'pay-with-fiber-agent:signer',
    spend: { min: 10n, max: 1000n, default: 20n },
    // The LSP's opening fee, as NPM.md tells the person: a gateway asking more at the opening is refused
    // before anything is spent. The cap is in dollars on both networks, as both LSPs set the fee in dollars.
  }
}
