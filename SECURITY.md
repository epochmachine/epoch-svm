# Security boundaries

Use GitHub private vulnerability reporting on this repository for sensitive findings. If unavailable, open an issue requesting a private contact without posting exploit details, signed transactions, invitation URLs or secrets.

* The historical executor accepts a limited subset of System transfers. It disables blockhash freshness for offline replay and verifies signatures. Account state is reconstructed from provider records. The replay cannot authenticate those records independently.
* Browser workers are untrusted. Reverse checks establish consistency of returned values with the assigned inputs. They cannot identify the hardware that performed the work.
* Room IDs and invitation fragments are bearer credentials. Treat them as secrets. The hosted API uses conditional writes to private Blob storage. Its operator can access room contents.
* Payments are voluntary mainnet SOL transfers. There is no escrow or guaranteed payment. Read the wallet summary and confirm every recipient and amount. A signed quote can be broadcast until expiry. Reconcile pending signatures before retrying.
* The circuit has a single-party setup and has not been independently audited. Do not rely on it for custody or settlement.
* Local tests use public historical data and mocked payment RPCs. They never require a funded wallet. Dependency audits do not establish the security of the application.
