import { readdir, readFile } from 'node:fs/promises'
import { describe, expect, expectTypeOf, it } from 'vitest'
import type {
  ForgotPasswordFormProps,
  ResetPasswordFormProps,
  SignInFormProps,
  SignUpFormProps,
} from '../src/ui/index.js'
import type {
  AuthActionResult,
  RequestPasswordResetAction,
  ResetPasswordAction,
  SignInAction,
  SignInSocialAction,
  SignUpAction,
} from '../src/ui/types.js'

const UI = new URL('../src/ui/', import.meta.url)

async function uiSources(): Promise<Array<[string, string]>> {
  const files = await readdir(UI, { recursive: true })
  const sources = files.filter((file) => /\.tsx?$/.test(file) && !file.includes('.test.'))
  return await Promise.all(
    sources.map(async (file): Promise<[string, string]> => [
      file,
      await readFile(new URL(file, UI), 'utf8'),
    ]),
  )
}

describe('the auth forms', () => {
  it('take each step as its own server action', () => {
    expectTypeOf<SignInFormProps['signInAction']>().toEqualTypeOf<SignInAction>()
    expectTypeOf<SignUpFormProps['signUpAction']>().toEqualTypeOf<SignUpAction>()
    expectTypeOf<
      ForgotPasswordFormProps['requestPasswordResetAction']
    >().toEqualTypeOf<RequestPasswordResetAction>()
    expectTypeOf<
      ResetPasswordFormProps['resetPasswordAction']
    >().toEqualTypeOf<ResetPasswordAction>()
  })

  it('get a result back from an email action and nothing from a social one', () => {
    expectTypeOf<
      Awaited<
        ReturnType<SignInAction | SignUpAction | RequestPasswordResetAction | ResetPasswordAction>
      >
    >().toEqualTypeOf<AuthActionResult>()
    expectTypeOf<ReturnType<SignInSocialAction>>().toEqualTypeOf<Promise<void>>()
  })

  it('never load better-auth in the browser', async () => {
    const sources = await uiSources()
    expect(sources.length).toBeGreaterThan(4)
    expect(sources.filter(([, source]) => /from '(better-auth|.*\/client\/)/.test(source))).toEqual(
      [],
    )
  })
})
