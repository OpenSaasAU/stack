import type { AccessContext } from '../access/types.js'
import type { OpenSaasConfig } from '../config/types.js'
import { bindSessionReadOnly } from '../access/actor.js'
import {
  invalidatesSessionVocabularyOf,
  withOwnSessionVocabulary,
} from '../access/session-vocabulary.js'
import { hookContextOf, type HookContextValues } from '../hooks/hook-context.js'
import { buildDbDelegate } from './index.js'
import { withSingletonProbe } from './write-target.js'

/** `context` on the same connection and transaction, with its `db` and its rules bound to the change. */
export function deriveContext(
  context: AccessContext,
  config: OpenSaasConfig,
  change: Pick<AccessContext, '_isSudo'> | Pick<AccessContext, '_hookContext'>,
): AccessContext {
  const derived: AccessContext = { ...context, ...change }
  bindSessionReadOnly(derived)
  derived.db = buildDbDelegate(config, context.ormHandle, derived)
  return withSingletonProbe(
    invalidatesSessionVocabularyOf(withOwnSessionVocabulary(derived, config), context),
  )
}

/** `context` for one write, so that a write inside a hook never carries its parent's values. */
export function withHookContext(
  context: AccessContext,
  config: OpenSaasConfig,
  values: HookContextValues,
): AccessContext {
  if (hookContextOf(context) === values) return context
  return deriveContext(context, context._config ?? config, { _hookContext: values })
}
