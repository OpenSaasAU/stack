import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const recipesDir = fileURLToPath(new URL('../../../recipes', import.meta.url))

const FRONT_MATTER = /^---\n([\s\S]*?)\n---\n+/

export interface Recipe {
  id: string
  title: string
  description: string
  packages: string | undefined
  body: string
}

async function recipeIds(): Promise<string[]> {
  const files = await readdir(recipesDir)
  return files
    .filter((file) => file.endsWith('.md'))
    .map((file) => path.basename(file, '.md'))
    .sort()
}

async function readRecipe(id: string): Promise<Recipe> {
  const markdown = await readFile(path.join(recipesDir, `${id}.md`), 'utf8')
  const header = markdown.match(FRONT_MATTER)
  if (header === null) throw new Error(`Recipe "${id}" has no front matter`)

  const values = new Map(
    header[1].split('\n').map((line) => {
      const colon = line.indexOf(':')
      return [line.slice(0, colon), line.slice(colon + 1).trim()] as const
    }),
  )
  return {
    id,
    title: values.get('title') ?? id,
    description: values.get('description') ?? '',
    packages: values.get('packages'),
    body: markdown.slice(header[0].length),
  }
}

export async function listRecipes(): Promise<Recipe[]> {
  return Promise.all((await recipeIds()).map(readRecipe))
}

export async function getRecipe(id: string): Promise<Recipe> {
  const ids = await recipeIds()
  if (!ids.includes(id)) {
    throw new Error(`There is no recipe "${id}". The recipes are: ${ids.join(', ')}`)
  }
  return readRecipe(id)
}
