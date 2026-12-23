const DIRECTIVE =
  /^\s*(?:eslint(?:-disable|-enable)?\b|global\b|globals\b|exported\b|@ts-(?:expect-error|ignore|nocheck|check)\b|prettier-ignore\b|@vitest-environment\b|@jsx|@jsxImportSource\b|@vite-ignore\b|webpack[A-Z]\w*:|turbopack[A-Z]\w*:|(?:istanbul|c8|v8) ignore\b|#__PURE__|@__PURE__)/
const TRIPLE_SLASH = /^\/\s*<(?:reference|amd-module)\b/

const DOCUMENTABLE = new Set([
  'ExportNamedDeclaration',
  'ExportDefaultDeclaration',
  'FunctionDeclaration',
  'TSDeclareFunction',
  'ClassDeclaration',
  'ClassBody',
  'MethodDefinition',
  'FunctionExpression',
  'TSParameterProperty',
  'PropertyDefinition',
  'TSAbstractMethodDefinition',
  'TSAbstractPropertyDefinition',
  'VariableDeclaration',
  'VariableDeclarator',
  'TSInterfaceDeclaration',
  'TSInterfaceBody',
  'TSPropertySignature',
  'TSMethodSignature',
  'TSCallSignatureDeclaration',
  'TSConstructSignatureDeclaration',
  'TSIndexSignature',
  'TSTypeAliasDeclaration',
  'TSTypeLiteral',
  'TSMappedType',
  'TSUnionType',
  'TSIntersectionType',
  'TSTypeAnnotation',
  'TSEnumDeclaration',
  'TSEnumBody',
  'TSEnumMember',
  'TSModuleDeclaration',
  'TSModuleBlock',
  'Identifier',
])

const isDirective = (comment) =>
  DIRECTIVE.test(comment.value) || (comment.type === 'Line' && TRIPLE_SLASH.test(comment.value))

function declaredNames(node) {
  if (node.type === 'VariableDeclaration') {
    return node.declarations.flatMap((d) => (d.id.type === 'Identifier' ? [d.id.name] : []))
  }
  return node.id?.type === 'Identifier' ? [node.id.name] : []
}

function exportedLocally(program) {
  const names = new Set()
  for (const statement of program.body) {
    if (statement.type === 'ExportNamedDeclaration' && !statement.source) {
      for (const specifier of statement.specifiers) names.add(specifier.local.name)
    }
    if (
      statement.type === 'ExportDefaultDeclaration' &&
      statement.declaration.type === 'Identifier'
    ) {
      names.add(statement.declaration.name)
    }
  }
  return names
}

function documentsExport(sourceCode, comment) {
  if (comment.type !== 'Block' || !comment.value.startsWith('*')) return false
  const token = sourceCode.getTokenAfter(comment, { includeComments: false })
  if (!token) return false
  let node = sourceCode.getNodeByRangeIndex(token.range[0])
  let exported = false
  let topLevel = null
  while (node && node.type !== 'Program') {
    if (!DOCUMENTABLE.has(node.type)) return false
    if (node.type === 'ExportNamedDeclaration' || node.type === 'ExportDefaultDeclaration') {
      exported = true
    }
    if (node.type === 'TSModuleDeclaration' && node.declare) exported = true
    if (node.parent?.type === 'Program') topLevel = node
    node = node.parent
  }
  if (exported || !topLevel || !node) return exported
  const local = exportedLocally(node)
  return declaredNames(topLevel).some((name) => local.has(name))
}

export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow comments. Directives and, where enabled, TSDoc on exported declarations are allowed.',
    },
    schema: [
      {
        type: 'object',
        properties: { allowExportedDocs: { type: 'boolean' } },
        additionalProperties: false,
      },
    ],
    messages: {
      noComment:
        'Comments are not allowed. Delete it. If undoing the code would cause a real bug, record the rule in docs/adr/rule-coverage.md. File an issue for a workaround. See .claude/skills/delete-comment.',
    },
  },
  create(context) {
    const allowExportedDocs = context.options[0]?.allowExportedDocs === true
    const sourceCode = context.sourceCode
    return {
      Program() {
        for (const comment of sourceCode.getAllComments()) {
          if (comment.type === 'Shebang' || isDirective(comment)) continue
          if (allowExportedDocs && documentsExport(sourceCode, comment)) continue
          context.report({ loc: comment.loc, messageId: 'noComment' })
        }
      },
    }
  },
}
