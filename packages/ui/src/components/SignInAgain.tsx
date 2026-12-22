'use client'

import * as React from 'react'
import type { ServerActionInput } from '../server/types.js'

const SignInHref = React.createContext<string | undefined>(undefined)

const LINK_TEXT = 'Sign in again'

export const SIGNED_OUT_SAVE = `You've been signed out. ${LINK_TEXT} to save.`
export const SIGNED_OUT_DELETE = `You've been signed out. ${LINK_TEXT} to delete this item.`

type ServerAction = (input: ServerActionInput) => Promise<unknown>

/** Marks the page as rendered with a session, so a write refused for want of one says so. */
export function SignInAgain({ href, children }: { href: string; children: React.ReactNode }) {
  return <SignInHref value={href}>{children}</SignInHref>
}

function refusedForNoSession(result: unknown): result is { noSession: true } {
  return (
    typeof result === 'object' &&
    result !== null &&
    'noSession' in result &&
    result.noSession === true
  )
}

/** `serverAction`, with a refusal caused by a session that has since ended worded as such. */
export function useSignedOutRefusal(serverAction: ServerAction): ServerAction {
  const signedInPage = React.useContext(SignInHref) !== undefined
  return React.useCallback(
    async (input) => {
      const result = await serverAction(input)
      if (!signedInPage || !refusedForNoSession(result)) return result
      return { ...result, error: input.action === 'delete' ? SIGNED_OUT_DELETE : SIGNED_OUT_SAVE }
    },
    [serverAction, signedInPage],
  )
}

/** `message`, with its "Sign in again" linked to the sign-in page in a new tab. */
export function RefusalMessage({ message }: { message: string }) {
  const href = React.useContext(SignInHref)
  const signedOut = [SIGNED_OUT_SAVE, SIGNED_OUT_DELETE].some((text) => message.includes(text))
  if (href === undefined || !signedOut) return message
  const [before, ...after] = message.split(LINK_TEXT)
  return (
    <>
      {before}
      <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-4">
        {LINK_TEXT}
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      {after.join(LINK_TEXT)}
    </>
  )
}
