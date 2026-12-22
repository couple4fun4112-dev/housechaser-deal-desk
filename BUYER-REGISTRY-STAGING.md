# Versioned Buyer Vault registry (staging only)

The shared buyer registry is independent of the Operations snapshot. Legacy snapshot buyer arrays and launch payload buyers do not qualify anyone. Reconcile local records manually: in Operations Center → Buyer Vault, use **Publish or revoke shared buyer** to stage one record at a time. Review current details in Deal Desk first. Revocation keeps a versioned tombstone instead of deleting the key. Never enter private financial documents or credentials.

Offer approval rereads the individual shared record and checks the version shown to the operator. A stale version, tombstone, unknown record or unqualified record holds the offer. Existing deal/task snapshot permissions and buyer-specific fit are not solved by this patch.

KV is eventually consistent: expected version rejects a stale write only against the record the Worker can see. This is not an atomic compare-and-swap, and another edge can see an old eligibility value. In isolated staging, serialize through one operator on one browser. After a mutation, confirm the updated version before starting offer review. Do not deploy this to production as a reliable multi-operator revocation or eligibility control; move buyer registry mutations/checks to a strongly consistent store and review the generic deal/task write surface first.
