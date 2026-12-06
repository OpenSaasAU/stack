import ts from 'typescript'

function sortedUnique(names: string[]): string[] {
  return [...new Set(names)].sort()
}

function climbParentheses(node: ts.Node): ts.Node {
  let current = node
  while (ts.isParenthesizedExpression(current.parent)) current = current.parent
  return current
}

function propertyNameText(name: ts.PropertyName): string | null {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text
  }
  return null
}

function patternNames(pattern: ts.ObjectBindingPattern): string[] | null {
  const names: string[] = []
  for (const element of pattern.elements) {
    if (element.dotDotDotToken) return null
    if (element.propertyName) {
      const text = propertyNameText(element.propertyName)
      if (text === null) return null
      names.push(text)
    } else if (ts.isIdentifier(element.name)) {
      names.push(element.name.text)
    } else {
      return null
    }
  }
  return sortedUnique(names)
}

function isNameOf(node: ts.Identifier): boolean {
  const parent = node.parent
  if (ts.isPropertyAccessExpression(parent)) return parent.name === node
  if (ts.isQualifiedName(parent)) return parent.right === node
  if (
    ts.isPropertyAssignment(parent) ||
    ts.isPropertyDeclaration(parent) ||
    ts.isPropertySignature(parent) ||
    ts.isMethodDeclaration(parent) ||
    ts.isMethodSignature(parent) ||
    ts.isGetAccessorDeclaration(parent) ||
    ts.isSetAccessorDeclaration(parent) ||
    ts.isEnumMember(parent) ||
    ts.isJsxAttribute(parent) ||
    ts.isMetaProperty(parent)
  ) {
    return parent.name === node
  }
  if (ts.isBindingElement(parent) || ts.isImportSpecifier(parent)) {
    return parent.propertyName === node
  }
  if (ts.isExportSpecifier(parent)) {
    return parent.propertyName !== undefined && parent.name === node
  }
  if (
    ts.isLabeledStatement(parent) ||
    ts.isBreakStatement(parent) ||
    ts.isContinueStatement(parent)
  ) {
    return parent.label === node
  }
  return false
}

function memberOf(node: ts.Identifier): string | null {
  const parent = node.parent
  if (
    ts.isPropertyAccessExpression(parent) &&
    parent.expression === node &&
    ts.isIdentifier(parent.name)
  ) {
    return parent.name.text
  }
  if (ts.isQualifiedName(parent) && parent.left === node) return parent.right.text
  return null
}

function memberNames(binding: ts.Identifier, scope: ts.Node): string[] | null {
  const names: string[] = []
  let seenAll = true
  const visit = (node: ts.Node): void => {
    if (!seenAll) return
    if (
      ts.isIdentifier(node) &&
      node !== binding &&
      node.text === binding.text &&
      !isNameOf(node)
    ) {
      const member = memberOf(node)
      if (member === null) {
        seenAll = false
        return
      }
      names.push(member)
    }
    ts.forEachChild(node, visit)
  }
  visit(scope)
  return seenAll && names.length > 0 ? sortedUnique(names) : null
}

function usesArguments(scope: ts.Node): boolean {
  let found = false
  const visit = (node: ts.Node): void => {
    if (found) return
    if (ts.isIdentifier(node) && node.text === 'arguments' && !isNameOf(node)) found = true
    else ts.forEachChild(node, visit)
  }
  visit(scope)
  return found
}

function blockScope(declaration: ts.VariableDeclaration): ts.Node | null {
  const list = declaration.parent
  if (!ts.isVariableDeclarationList(list)) return null
  if ((list.flags & (ts.NodeFlags.Let | ts.NodeFlags.Const)) === 0) return null
  const statement = list.parent
  if (!ts.isVariableStatement(statement)) return null
  if (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Export) return null
  const container = statement.parent
  if (ts.isCaseClause(container) || ts.isDefaultClause(container)) return container.parent
  return container
}

function declarationNames(declaration: ts.VariableDeclaration): string[] | null {
  if (ts.isObjectBindingPattern(declaration.name)) return patternNames(declaration.name)
  if (!ts.isIdentifier(declaration.name)) return null
  const scope = blockScope(declaration)
  return scope === null ? null : memberNames(declaration.name, scope)
}

function awaitedNames(awaited: ts.AwaitExpression): string[] | null {
  const top = climbParentheses(awaited)
  const parent = top.parent
  if (
    ts.isPropertyAccessExpression(parent) &&
    parent.expression === top &&
    ts.isIdentifier(parent.name)
  ) {
    return [parent.name.text]
  }
  if (ts.isVariableDeclaration(parent) && parent.initializer === top) {
    return declarationNames(parent)
  }
  return null
}

function callbackNames(callback: ts.Expression | undefined): string[] | null {
  if (!callback || !(ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))) {
    return null
  }
  if (ts.isFunctionExpression(callback) && usesArguments(callback.body)) return null
  const parameter = callback.parameters[0]
  if (!parameter || parameter.dotDotDotToken) return null
  if (ts.isObjectBindingPattern(parameter.name)) return patternNames(parameter.name)
  if (ts.isIdentifier(parameter.name)) return memberNames(parameter.name, callback)
  return null
}

function inferDynamicNames(call: ts.CallExpression): string[] | null {
  const top = climbParentheses(call)
  const parent = top.parent
  if (ts.isAwaitExpression(parent)) return awaitedNames(parent)
  if (
    ts.isPropertyAccessExpression(parent) &&
    parent.expression === top &&
    parent.name.text === 'then'
  ) {
    const then = parent.parent
    if (ts.isCallExpression(then) && then.expression === parent) {
      return callbackNames(then.arguments[0])
    }
  }
  return null
}

export function dynamicImportNames(call: ts.CallExpression): string[] {
  return inferDynamicNames(call) ?? ['*']
}

export function namespaceImportNames(binding: ts.Identifier): string[] {
  return memberNames(binding, binding.getSourceFile()) ?? ['*']
}
