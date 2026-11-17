import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

/**
 * What the build needs to know about a module, read from the registry's
 * source: src/modules/index.ts for which modules are registered and in
 * what order, each manifest for its identity. Read, never run — a manifest
 * imports its views, and the views need a browser — so the fields below
 * must be written in the manifest as plain values (they all are; the build
 * says which one is not).
 */
export interface ModuleIdentity {
  id: string
  name: string
  description: string
  basePath: string
  /** As the manifest writes it: a colour, or a var(--token) from the stylesheet. */
  accentColor: string
  /** The lucide-react export the manifest's icon is. */
  icon: string
  supportsStandalone: boolean
}

interface Registration {
  /** The manifest's exported name, e.g. tasksManifest. */
  manifest: string
  /** Where index.ts imports it from, e.g. ./tasks/manifest. */
  from: string
}

const parse = (file: string, text: string) =>
  ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)

/** Named imports of a file: local name → where from, and under what name. */
function namedImports(source: ts.SourceFile): Map<string, { from: string; name: string }> {
  const imports = new Map<string, { from: string; name: string }>()
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue
    const bindings = statement.importClause?.namedBindings
    if (!bindings || !ts.isNamedImports(bindings)) continue
    for (const element of bindings.elements) {
      imports.set(element.name.text, {
        from: statement.moduleSpecifier.text,
        name: (element.propertyName ?? element.name).text,
      })
    }
  }
  return imports
}

/** The `registry.register(xManifest)` calls of src/modules/index.ts, in order. */
export function readRegistrations(file: string, text: string): Registration[] {
  const source = parse(file, text)
  const imports = namedImports(source)
  const registrations: Registration[] = []
  const visit = (node: ts.Node) => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === 'registry' &&
      node.expression.name.text === 'register'
    ) {
      const argument = node.arguments[0]
      const imported = argument && ts.isIdentifier(argument) ? imports.get(argument.text) : undefined
      if (!imported) {
        throw new Error(`${file}: registry.register(${argument?.getText(source) ?? ''}) must be given an imported manifest`)
      }
      registrations.push({ manifest: imported.name, from: imported.from })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return registrations
}

/** A manifest's identity, from the object `export const <name>: ModuleManifest = { … }` is written as. */
export function readIdentity(file: string, text: string, manifest: string): ModuleIdentity {
  const source = parse(file, text)
  let object: ts.ObjectLiteralExpression | undefined
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === manifest) {
      let value = node.initializer
      while (value && (ts.isSatisfiesExpression(value) || ts.isAsExpression(value))) value = value.expression
      if (value && ts.isObjectLiteralExpression(value)) object = value
    }
    if (!object) ts.forEachChild(node, visit)
  }
  visit(source)
  if (!object) throw new Error(`${file}: no object named ${manifest}`)

  const values = new Map<string, ts.Expression>()
  for (const property of object.properties) {
    if (ts.isPropertyAssignment(property) && (ts.isIdentifier(property.name) || ts.isStringLiteral(property.name))) {
      values.set(property.name.text, property.initializer)
    }
  }
  const plain = (field: string): string => {
    const value = values.get(field)
    if (!value || !ts.isStringLiteralLike(value)) {
      throw new Error(`${file}: ${manifest}.${field} must be a plain string — the build reads it without running the module`)
    }
    return value.text
  }
  const flag = (field: string): boolean => {
    const kind = values.get(field)?.kind
    if (kind !== ts.SyntaxKind.TrueKeyword && kind !== ts.SyntaxKind.FalseKeyword) {
      throw new Error(`${file}: ${manifest}.${field} must be written true or false — the build reads it without running the module`)
    }
    return kind === ts.SyntaxKind.TrueKeyword
  }
  const icon = values.get('icon')
  const imported = icon && ts.isIdentifier(icon) ? namedImports(source).get(icon.text) : undefined
  if (imported?.from !== 'lucide-react') {
    throw new Error(`${file}: ${manifest}.icon must be an icon imported from lucide-react — the build draws the module's app icon from it`)
  }

  return {
    id: plain('id'),
    name: plain('name'),
    description: plain('description'),
    basePath: plain('basePath'),
    accentColor: plain('accentColor'),
    icon: imported.name,
    supportsStandalone: flag('supportsStandalone'),
  }
}

/** Every registered module's identity, in registry order. `modulesDir` is src/modules. */
export function readModuleRegistry(modulesDir: string): ModuleIdentity[] {
  const index = path.join(modulesDir, 'index.ts')
  return readRegistrations(index, readFileSync(index, 'utf8')).map(({ manifest, from }) => {
    const base = path.resolve(modulesDir, from)
    const file = [`${base}.tsx`, `${base}.ts`].find((candidate) => existsSync(candidate))
    if (!file) throw new Error(`${index}: cannot find ${from}`)
    return readIdentity(file, readFileSync(file, 'utf8'), manifest)
  })
}
