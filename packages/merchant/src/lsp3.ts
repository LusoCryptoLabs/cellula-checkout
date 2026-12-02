// LSP3 on testnet, the LSP3 line (fnn on the lsp-support line), as the
// wallet's fiber/config.ts has it: its gateway, its node and its reserve. Nucleus on mainnet, the
// same line: its gateway and its node, below. Kept apart from start.ts so
// a script can use them without the session. LSP3 alone: the vendored v3 signer refuses a channel
// of the LSP2 line, so a kit on this line never reads an LSP2 channel's file (CHANNEL_FILE).

export const LAB_GATEWAY = 'https://cellula-fiber-lab.compartmentalizer.lusocryptolabs.com/lsp3'

/** LSP3's node id, and the args of the lock its share of a close goes to (the secp256k1 lock of
 * its funding key). Nothing starts while they are empty (lsp3Ready). */
export const LSP3_NODE = { pubkey: '0363bd9eef366a52c7cf328872769a147634b35e92f6b8a3c7b37b29005aa1a644', shutdownArgs: '0xa2fd49a1a931c106e0e93fc9a3354d0637d0465f' }

export const LSP3_PUBKEY = LSP3_NODE.pubkey

/** What a channel holds back on this side, in CKB: 100 with the full payment hash layout (58-byte
 * commitment args), the only one on the LSP3 line. It comes back when the channel closes. */
export const RESERVE_CKB = 100

/** The channel's file in a data directory: a name of the LSP3 line, so the v3 signer is never handed
 * a file of the LSP2 line (channel.json), which it refuses. */
export const CHANNEL_FILE = 'channel3.json'

/** Throws while LSP3's node is not named here: a session would register with an unknown LSP. */
export function lsp3Ready() {
  if (!LSP3_NODE.pubkey || !LSP3_NODE.shutdownArgs) throw new Error("LSP3's node is not named yet: set LSP3_NODE in packages/merchant/src/lsp3.ts")
}

/** The two networks the kit runs on. Testnet unless told. */
export type Network = 'testnet' | 'mainnet'

/** Reads a network as a person writes it: testnet when unset, and nothing but the two names. */
export function networkOf(v: string | undefined | null): Network {
  if (v == null || v === '' || v === 'testnet') return 'testnet'
  if (v === 'mainnet') return 'mainnet'
  throw new Error(`the network is testnet or mainnet, not ${v}`)
}

/** Nucleus, the LSP on mainnet: its gateway. */
export const NUCLEUS_GATEWAY = 'https://lsp.cellula.id/lsp'

/** Nucleus's node id, and the args of the lock its share of a close goes to (the secp256k1 lock of
 * its funding key). */
export const NUCLEUS_NODE = { pubkey: '028928256136f27bf9471f901162c93f21c80efb9c2879ae5baae05e7a7438f3ca', shutdownArgs: '0x3732a8ae532e53a892a843bb4b52bbd6ba5e78ce' }

/** Public CKB nodes on mainnet, never the LSP's: the signer checks the chain on its own. */
export const MAINNET_CKB_NODES = ['https://mainnet.ckb.dev/', 'https://mainnet.ckbapp.dev/']

/** Where the kit reads what one CKB is worth in US dollars on mainnet, for the opening fee's cap:
 * a source of its own, never the LSP's gateway, which the cap is there against. */
export const PRICE_URL = 'https://cellula.id/api/price'

/** The most the opening fee may be on mainnet, in US dollars at PRICE_URL's price: Nucleus asks
 * US$1 at its own price, and the cap leaves room for the two prices to differ. */
export const OPENING_FEE_CAP_USD = 3

/** The cap in CKB while no price can be read: Nucleus's US$1 fee was 1,235 CKB on 2026-12-02. */
export const OPENING_FEE_NO_PRICE_CKB = 2000
