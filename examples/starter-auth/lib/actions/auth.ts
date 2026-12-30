'use server'

import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { postAuthEndpoint, signOutAndConfirm } from '@opensaas/stack-auth/server'
import type {
  AuthActionResult,
  SignInInput,
  SignUpInput,
  RequestPasswordResetInput,
  ResetPasswordInput,
} from '@opensaas/stack-auth/ui'

async function postToAuth(path: string, body: Record<string, unknown>): Promise<AuthActionResult> {
  const cookieStore = await cookies()
  return postAuthEndpoint(auth, {
    path,
    body,
    headers: await headers(),
    setCookie: (name, value, options) => cookieStore.set(name, value, options),
  })
}

export async function signInAction(input: SignInInput): Promise<AuthActionResult> {
  return postToAuth('/sign-in/email', {
    email: input.email,
    password: input.password,
    ...(input.oauthQuery ? { oauth_query: input.oauthQuery } : {}),
  })
}

export async function signUpAction(input: SignUpInput): Promise<AuthActionResult> {
  return postToAuth('/sign-up/email', {
    name: input.name,
    email: input.email,
    password: input.password,
  })
}

export async function requestPasswordResetAction(
  input: RequestPasswordResetInput,
): Promise<AuthActionResult> {
  return postToAuth('/request-password-reset', {
    email: input.email,
    redirectTo: '/reset-password',
  })
}

export async function resetPasswordAction(input: ResetPasswordInput): Promise<AuthActionResult> {
  return postToAuth('/reset-password', { newPassword: input.password, token: input.token })
}

export async function signOutAction(): Promise<void> {
  const logoutUrl = await signOutAndConfirm(auth, await headers())
  redirect(logoutUrl ?? '/sign-in')
}
