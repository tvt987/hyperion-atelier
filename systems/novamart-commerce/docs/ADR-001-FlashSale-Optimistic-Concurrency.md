# ADR-001: Flash Sale Optimistic Concurrency & Anti-Double-Spend Voucher Guard

- **Status:** Accepted
- **Date:** 2026-12-06
- **Context:** Flash Sale drops and high-value platform vouchers attract burst spikes (`5,000+ RPS`) where naive read-then-write checkouts cause inventory overselling (`sold > quota`) and voucher double-redemption.
- **Decision:**
  1. Every Flash Sale SKU carries a monotonically increasing `RowVersion` (`long`). Reservation requires either a matching `ExpectedRowVersion` (when strict optimistic check is enabled) or atomic compare-and-swap under a sharded per-SKU lock, returning HTTP `409 Conflict` on mismatch or quota exhaustion.
  2. Every reservation and voucher redemption requires a client-supplied `IdempotencyKey`. Replays within the active campaign window return `409 Conflict` (`DUPLICATE_IDEMPOTENCY_KEY`) or idempotent status without double-decrementing stock.
  3. Zero-oversell invariant `SoldCount <= Quota` is mathematically enforced and verified under 200 concurrent tasks in xUnit Release CI.
