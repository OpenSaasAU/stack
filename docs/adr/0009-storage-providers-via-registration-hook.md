# Storage providers are constructed via a registration hook, not a hardcoded factory switch

The storage runtime's `createStorageProvider` is a closed `switch` that constructs only `local` and throws for every other `type`. The S3 and Vercel-Blob provider packages exist and implement the provider interface, but nothing can construct them, and there is no way to add a custom provider. We make the runtime resolve a provider's constructor through a **Provider registry** that the host populates, rather than a hardcoded switch.

## Decisions

- **A registration hook, not a switch.** Custom providers become possible, and the runtime stops deciding which providers exist.
- **Provider packages stay optional dependencies.** Wiring them into the factory directly would force the AWS / Vercel SDKs onto every storage user and bloat every serverless function — the same eager-dependency problem flagged in ADR-0008. The host opts in by registering.
- **Reads never construct a provider.** Existing assets render with no provider call. The registration gap therefore only ever affected _uploads_ — which is why this corrects, rather than blocks, the "Vercel Blob is first-class" intent of ADR-0006.

## Why this is worth recording

A reader will see a registry where a one-line `switch` would obviously do, and want to "simplify" it back. That regression would re-force every provider's SDK as a hard dependency of `@opensaas/stack-storage` and defeat the optional-provider-package design. Recording the trade-off — an open, host-populated registry versus a closed switch — stops that, and pins down what "supported provider" means: _registerable_, not _built into the factory_.

## Checked by

3 of this ADR's rules are checked by a test or pattern. The rules and their checks are listed under ADR-0009 in [rule-coverage.md](rule-coverage.md).
