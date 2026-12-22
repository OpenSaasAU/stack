import ts from 'typescript'
import { dynamicImportNames, namespaceImportNames } from './import-names.js'

export type ImportKind = 'static' | 'dynamic' | 'require' | 're-export' | 'import-equals'

export type Directive = 'client' | 'server' | null

export interface FoundImport {
  specifier: string
  kind: ImportKind
  names: string[]
  typeOnly: boolean
}

export interface ParsedModule {
  directive: Directive
  imports: FoundImport[]
  exports: string[]
}

function scriptKindOf(file: string): ts.ScriptKind {
  if (file.endsWith('.tsx')) return ts.ScriptKind.TSX
  if (file.endsWith('.jsx')) return ts.ScriptKind.JSX
  if (/\.[cm]?js$/.test(file)) return ts.ScriptKind.JS
  return ts.ScriptKind.TS
}

type NamedImport = Pick<FoundImport, 'names' | 'typeOnly'>

function splitByErasure(
  specifiers: readonly (ts.ImportSpecifier | ts.ExportSpecifier)[],
  runtimeNames: string[] = [],
): NamedImport[] {
  const exportedName = (e: ts.ImportSpecifier | ts.ExportSpecifier) =>
    (e.propertyName ?? e.name).text
  const typeNames = specifiers.filter((e) => e.isTypeOnly).map(exportedName)
  const valueNames = specifiers.filter((e) => !e.isTypeOnly).map(exportedName)
  const runtime = { names: [...runtimeNames, ...valueNames], typeOnly: false }
  if (typeNames.length === 0) return [runtime]
  const erased = { names: typeNames, typeOnly: true }
  return runtime.names.length === 0 ? [erased] : [runtime, erased]
}

function importedNames(node: ts.ImportDeclaration): NamedImport[] {
  const clause = node.importClause
  if (!clause) return [{ names: [], typeOnly: false }]
  const defaultNames = clause.name ? ['default'] : []
  const bindings = clause.namedBindings
  if (clause.isTypeOnly) {
    const names = !bindings
      ? defaultNames
      : ts.isNamespaceImport(bindings)
        ? ['*']
        : bindings.elements.map((e) => (e.propertyName ?? e.name).text)
    return [{ names, typeOnly: true }]
  }
  if (bindings && ts.isNamespaceImport(bindings)) {
    return [{ names: [...defaultNames, ...namespaceImportNames(bindings.name)], typeOnly: false }]
  }
  return splitByErasure(bindings?.elements ?? [], defaultNames)
}

function reExportedNames(node: ts.ExportDeclaration): NamedImport[] {
  const clause = node.exportClause
  if (!clause || ts.isNamespaceExport(clause)) return [{ names: ['*'], typeOnly: node.isTypeOnly }]
  if (!node.isTypeOnly) return splitByErasure(clause.elements)
  const names = clause.elements.map((e) => (e.propertyName ?? e.name).text)
  return [{ names, typeOnly: true }]
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((m) => m.kind === kind)
}

function bindingNames(name: ts.BindingName, into: string[]): void {
  if (ts.isIdentifier(name)) {
    into.push(name.text)
    return
  }
  for (const element of name.elements) {
    if (ts.isBindingElement(element)) bindingNames(element.name, into)
  }
}

function leadingDirective(source: ts.SourceFile): Directive {
  for (const statement of source.statements) {
    if (!ts.isExpressionStatement(statement) || !ts.isStringLiteral(statement.expression)) break
    const text = statement.expression.text
    if (text === 'use client') return 'client'
    if (text === 'use server') return 'server'
  }
  return null
}

function commonJsExportName(expression: ts.Expression): string | null {
  if (!ts.isBinaryExpression(expression)) return null
  if (expression.operatorToken.kind !== ts.SyntaxKind.EqualsToken) return null
  const target = expression.left
  if (!ts.isPropertyAccessExpression(target)) return null
  const owner = target.expression
  if (ts.isIdentifier(owner) && owner.text === 'module' && target.name.text === 'exports') {
    return 'default'
  }
  if (ts.isIdentifier(owner) && owner.text === 'exports') return target.name.text
  if (
    ts.isPropertyAccessExpression(owner) &&
    ts.isIdentifier(owner.expression) &&
    owner.expression.text === 'module' &&
    owner.name.text === 'exports'
  ) {
    return target.name.text
  }
  return null
}

function exportedNames(source: ts.SourceFile): string[] {
  const typeNames = new Set<string>()
  const valueNames = new Set<string>()
  for (const statement of source.statements) {
    if (ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) {
      typeNames.add(statement.name.text)
    } else if (ts.isImportDeclaration(statement) && statement.importClause) {
      const clause = statement.importClause
      const erased = clause.isTypeOnly
      if (clause.name) (erased ? typeNames : valueNames).add(clause.name.text)
      const bindings = clause.namedBindings
      if (bindings && ts.isNamespaceImport(bindings)) {
        ;(erased ? typeNames : valueNames).add(bindings.name.text)
      }
      if (bindings && ts.isNamedImports(bindings)) {
        for (const e of bindings.elements) {
          ;(erased || e.isTypeOnly ? typeNames : valueNames).add(e.name.text)
        }
      }
    } else if (
      (ts.isFunctionDeclaration(statement) ||
        ts.isClassDeclaration(statement) ||
        ts.isEnumDeclaration(statement)) &&
      statement.name
    ) {
      valueNames.add(statement.name.text)
    } else if (ts.isVariableStatement(statement)) {
      const names: string[] = []
      for (const declaration of statement.declarationList.declarations) {
        bindingNames(declaration.name, names)
      }
      for (const name of names) valueNames.add(name)
    }
  }

  const found: string[] = []
  for (const statement of source.statements) {
    const exported = hasModifier(statement, ts.SyntaxKind.ExportKeyword)
    const declared = hasModifier(statement, ts.SyntaxKind.DeclareKeyword)
    const isDefault = hasModifier(statement, ts.SyntaxKind.DefaultKeyword)
    if (ts.isVariableStatement(statement) && exported && !declared) {
      for (const declaration of statement.declarationList.declarations) {
        bindingNames(declaration.name, found)
      }
    } else if (
      (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) &&
      exported &&
      !declared
    ) {
      if (isDefault) found.push('default')
      else if (statement.name) found.push(statement.name.text)
    } else if (
      ts.isEnumDeclaration(statement) &&
      exported &&
      !declared &&
      !hasModifier(statement, ts.SyntaxKind.ConstKeyword)
    ) {
      found.push(statement.name.text)
    } else if (
      ts.isModuleDeclaration(statement) &&
      exported &&
      !declared &&
      ts.isIdentifier(statement.name)
    ) {
      found.push(statement.name.text)
    } else if (ts.isImportEqualsDeclaration(statement) && exported && !statement.isTypeOnly) {
      found.push(statement.name.text)
    } else if (ts.isExportAssignment(statement)) {
      const expression = statement.expression
      const typeOnly =
        ts.isIdentifier(expression) &&
        typeNames.has(expression.text) &&
        !valueNames.has(expression.text)
      if (!typeOnly) found.push('default')
    } else if (ts.isExportDeclaration(statement) && !statement.isTypeOnly) {
      const clause = statement.exportClause
      if (clause && ts.isNamespaceExport(clause)) {
        found.push(clause.name.text)
      } else if (clause && ts.isNamedExports(clause)) {
        for (const element of clause.elements) {
          if (element.isTypeOnly) continue
          const local = (element.propertyName ?? element.name).text
          if (!statement.moduleSpecifier && typeNames.has(local) && !valueNames.has(local)) {
            continue
          }
          found.push(element.name.text)
        }
      }
    } else if (ts.isExpressionStatement(statement)) {
      const name = commonJsExportName(statement.expression)
      if (name !== null) found.push(name)
    }
  }
  return [...new Set(found)].sort()
}

function collectImports(source: ts.SourceFile): FoundImport[] {
  const found: FoundImport[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      for (const named of importedNames(node)) {
        found.push({ specifier: node.moduleSpecifier.text, kind: 'static', ...named })
      }
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      for (const named of reExportedNames(node)) {
        found.push({ specifier: node.moduleSpecifier.text, kind: 're-export', ...named })
      }
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      ts.isStringLiteralLike(node.moduleReference.expression)
    ) {
      found.push({
        specifier: node.moduleReference.expression.text,
        kind: 'import-equals',
        names: ['*'],
        typeOnly: node.isTypeOnly,
      })
    } else if (ts.isCallExpression(node)) {
      const argument = node.arguments[0]
      const isImport = node.expression.kind === ts.SyntaxKind.ImportKeyword
      const isRequire = ts.isIdentifier(node.expression) && node.expression.text === 'require'
      if ((isImport || isRequire) && argument && ts.isStringLiteralLike(argument)) {
        found.push({
          specifier: argument.text,
          kind: isImport ? 'dynamic' : 'require',
          names: isImport ? dynamicImportNames(node) : ['*'],
          typeOnly: false,
        })
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

export function parseModule(text: string, file: string): ParsedModule {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKindOf(file))
  return {
    directive: leadingDirective(source),
    imports: collectImports(source),
    exports: exportedNames(source),
  }
}
