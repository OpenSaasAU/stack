export type ProjectNameValidation = { ok: true; name: string } | { ok: false; message: string }

const PROJECT_NAME_PATTERN = /^[a-z0-9-]+$/

export function validateProjectName(name: string | undefined | null): ProjectNameValidation {
  if (!name) {
    return { ok: false, message: 'Project name is required' }
  }
  if (!PROJECT_NAME_PATTERN.test(name)) {
    return {
      ok: false,
      message: 'Project name must only contain lowercase letters, numbers, and hyphens',
    }
  }
  return { ok: true, name }
}
