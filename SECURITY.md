# Security boundaries

Use GitHub private vulnerability reporting on this repository for sensitive findings. If unavailable, open an issue requesting a private contact without posting exploit details, signed transactions, invitation URLs or secrets.

* The historical executor accepts a limited subset of System transfers. It disables blockhash freshness for offline replay and verifies signatures. Account state is reconstructed from provider records. The replay cannot authenticate those records independently.
* Browser workers are untrusted. Reverse checks establish consistency of returned values with the assigned inputs. They cannot identify the hardware that performed the work.
* The host-only room cookie and invitation fragments are bearer credentials. Treat them as secrets. The hosted API uses conditional writes to private Blob storage. Its operator can access room contents.
* Payments are voluntary mainnet SOL transfers. There is no escrow or guaranteed payment. Read the wallet summary and confirm every recipient and amount. A signed quote can be broadcast until expiry. Reconcile pending signatures before retrying.
* The circuit has a single-party setup and has not been independently audited. Do not rely on it for custody or settlement.
* Local tests use public historical data and mocked payment RPCs. They never require a funded wallet. Dependency audits do not establish the security of the application.

## What the server can sign

The server holds no buyer private key. In [the payout builder](market.cjs), feePayer identifies a public address. The [browser wallet](public/market.js) signs the transfer. The server checks the exact quoted message, signature count and cryptographic signature before recording it. The [payment test](test/payment.test.cjs) generates ephemeral test keys and blocks real RPC traffic.

## Room access

[Session bootstrap](session.cjs) issues a Secure, HttpOnly, SameSite=Strict cookie. The [API](api/backend.js) requires a matching HTTPS origin and a custom client header. The header is an anti-CSRF control, not a secret. A returning browser can migrate its previous room capability once. The browser discards its old stored copy after a successful room request. Migration does not revoke previously copied credentials. Clearing cookies can lose access to that room. Script injection could still initiate actions in an active session.

[RPC configuration](rpc.cjs) fixes the Helius mainnet origin and requires a server-only API key. An upstream response is still a trust assumption.

## Payout recovery

[The room handler](cloud.cjs) loads private Blob data into a request-local SQLite ledger. It saves the signed wire and pending signature using a conditional write before sending the transaction. A conflicting write forces a fresh read. The next status check reconciles the stored signature against Solana and persists any finalized result. Availability and retention depend on the configured Blob store.

[The payment test](test/payment.test.cjs) uses an in-memory substitute for Blob and mocked RPC responses. It exercises a failed write, a lost submission response, duplicate rejection, and recovery using a new ledger instance. This checks application ordering and does not measure provider durability. Back up the store and restrict access to pending transaction data.
