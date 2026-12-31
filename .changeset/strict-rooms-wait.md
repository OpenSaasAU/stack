---
'@opensaas/stack-core': minor
---

`context.transaction` takes an isolation level

    await context.transaction(
      async (tx) => {
        const taken = await tx.db.Reservation.where({ day: { equals: day } }).first()
        if (!taken) await tx.db.Reservation.create({ data: { day } })
      },
      { isolationLevel: 'Serializable' },
    )

The levels are `'ReadCommitted'`, `'RepeatableRead'` and `'Serializable'`, and leaving the option out changes nothing. Serializable protects only against other Serializable transactions, so ask for it in every writer of the rule, and retry the whole call on `SerializationFailure`. A nested call that asks for a stronger level than the open transaction has throws `TransactionIsolationError`. A procedure's `context.transaction` takes the option too. `.forUpdate()` on the parent row is still the first choice where there is one.
