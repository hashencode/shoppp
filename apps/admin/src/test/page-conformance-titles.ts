import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import ts from 'typescript'
import { zhCNMessages } from '../shared/i18n/translations'
import type { ConformanceIssue } from './page-conformance-rules'

function parse(file: string) {
  return ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
}

function walk(node: ts.Node, visit: (node: ts.Node) => void) {
  visit(node)
  ts.forEachChild(node, (child) => walk(child, visit))
}

function field(object: ts.ObjectLiteralExpression, name: string) {
  return object.properties.find(
    (prop): prop is ts.PropertyAssignment =>
      ts.isPropertyAssignment(prop) && prop.name.getText() === name
  )?.initializer
}

function literal(node?: ts.Node) {
  return node && ts.isStringLiteralLike(node) ? node.text : undefined
}

function titleText(node: ts.Node | undefined, translated = false) {
  if (node && ts.isJsxExpression(node)) node = node.expression
  if (
    node &&
    ts.isCallExpression(node) &&
    node.expression.getText() === 't' &&
    node.arguments.length === 1
  ) {
    translated = true
    node = node.arguments[0]
  }
  const key = node && ts.isJsxText(node) ? node.text.trim() : literal(node)
  if (key === undefined) return undefined
  return { 'en-US': key, 'zh-CN': translated ? (zhCNMessages[key] ?? key) : key }
}

type TitleText = ReturnType<typeof titleText>
type Heading = { node: ts.Node; text: TitleText }

// StandardListPageRecipe receives an object literal or a local useMemo(() => ({ ... })) spec.
function listHeading(
  spec: ts.Node | undefined,
  locals: Map<string, ts.Expression>
): Heading | undefined {
  if (spec && ts.isJsxExpression(spec)) spec = spec.expression
  if (spec && ts.isIdentifier(spec)) spec = locals.get(spec.text)
  if (spec && ts.isCallExpression(spec) && spec.expression.getText() === 'useMemo') {
    const factory = spec.arguments[0]
    spec = factory && ts.isArrowFunction(factory) ? factory.body : undefined
  }
  if (spec && ts.isParenthesizedExpression(spec)) spec = spec.expression
  if (!spec || !ts.isObjectLiteralExpression(spec)) return
  const title = field(spec, 'pageTitle')
  if (!title) return
  const hidden = field(spec, 'pageTitleHidden')
  if (
    (hidden && hidden.kind !== ts.SyntaxKind.FalseKeyword) ||
    spec.properties.some(ts.isSpreadAssignment)
  )
    return
  return { node: title, text: titleText(title) }
}

function pageHeadings(component: ts.Node, routeTitle: TitleText): Heading[] {
  const headings: Heading[] = []
  const locals = new Map<string, ts.Expression>()
  walk(component, (node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer)
      locals.set(node.name.text, node.initializer)
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText()
      const attrs = node.attributes.properties
      const attr = (name: string) =>
        attrs.find(
          (item): item is ts.JsxAttribute => ts.isJsxAttribute(item) && item.name.getText() === name
        )
      if (tag === 'StandardListPageRecipe') {
        const heading =
          !attrs.some(ts.isJsxSpreadAttribute) && listHeading(attr('spec')?.initializer, locals)
        headings.push(heading || { node, text: undefined })
      }
      if (tag === 'h1' && ts.isJsxElement(node.parent)) {
        const content = node.parent.children.filter(
          (child) => !ts.isJsxText(child) || child.text.trim()
        )
        headings.push({ node, text: content.length === 1 ? titleText(content[0]) : undefined })
      }
      if (tag === 'SettingsFormLayout') headings.push({ node, text: routeTitle })
      if (!['CustomPageRecipe', 'PageHeaderWithBack'].includes(tag)) return
      const title = attr('title')
      const hidden = attr('titleHidden')
      const visible =
        !hidden ||
        (hidden.initializer &&
          ts.isJsxExpression(hidden.initializer) &&
          hidden.initializer.expression?.kind === ts.SyntaxKind.FalseKeyword)
      const text = title || tag !== 'CustomPageRecipe' ? titleText(title?.initializer) : routeTitle
      headings.push({
        node,
        text: visible && !attrs.some(ts.isJsxSpreadAttribute) ? text : undefined,
      })
    }
  })
  return headings
}

// Bind the lazy import to its named export. A sibling export in a shared module can have a different heading.
function routePage(component: ts.Node) {
  let specifier: string | undefined
  let name: string | undefined
  walk(component, (node) => {
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      specifier = literal(node.arguments[0])
    }
    if (
      ts.isPropertyAssignment(node) &&
      node.name.getText() === 'default' &&
      ts.isPropertyAccessExpression(node.initializer)
    ) {
      name = node.initializer.name.text
    }
  })
  if (!specifier || !name) return
  const base = resolve(dirname(component.getSourceFile().fileName), specifier)
  const file = [base, base + '.tsx', base + '.ts', base + '/index.tsx', base + '/index.ts'].find(
    (candidate) => /\.tsx?$/.test(candidate) && existsSync(candidate)
  )
  if (!file) return
  const source = parse(file)
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && statement.name?.text === name) return statement
    if (ts.isVariableStatement(statement)) {
      const declaration = statement.declarationList.declarations.find(
        (item) => item.name.getText() === name
      )
      if (declaration) return declaration
    }
  }
}

export function auditRouteTitles(
  adminRoot: string,
  renderedTitleRoutes: ReadonlySet<string>
): ConformanceIssue[] {
  const issues: ConformanceIssue[] = []
  const routes = parse(join(adminRoot, 'src/routes/routes.config.ts'))
  walk(routes, (route) => {
    if (!ts.isObjectLiteralExpression(route) || !ts.isArrayLiteralExpression(route.parent)) return
    const path = field(route, 'path')
    const component = field(route, 'component')
    if (!path || !component) return
    const url = literal(path)
    if (url === '*' || url?.startsWith('/dev') || url?.startsWith('/template')) return
    const report = (rule: string, node: ts.Node, message: string) => {
      const source = node.getSourceFile()
      const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1
      issues.push({
        rule,
        file: relative(adminRoot, source.fileName),
        line,
        message: `${url ?? path.getText()} ${message}`,
      })
    }
    const routeTitle = titleText(field(route, 'title'), true)
    const menu = field(route, 'inMenu')
    if (
      !url ||
      !routeTitle ||
      !menu ||
      ![ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword].includes(menu.kind)
    ) {
      report('title-review', path, '路由元数据无法静态确定，请核对实际标题。')
      return
    }
    const inMenu = menu.kind === ts.SyntaxKind.TrueKeyword
    function compare(label: string, node: ts.Node, actual: TitleText) {
      if (!actual || !routeTitle) {
        report('title-review', node, `${label}需在页面中核对。`)
        return
      }
      const different = (['zh-CN', 'en-US'] as const)
        .filter((locale) => actual[locale] !== routeTitle[locale])
        .map((locale) => `${locale} “${actual[locale]}” / “${routeTitle[locale]}”`)
      if (different.length) {
        // Detail and form titles can include the entity or mode; their actual state needs a render.
        const review = label === '页面标题' && !inMenu
        report(
          review ? 'title-review' : 'title-mismatch',
          node,
          `${label}与路由标题有差异（${different.join('，')}）${review ? '，请核对详情或表单状态' : ''}。`
        )
      }
    }
    const menuTitle = field(route, 'menuTitle')
    if (inMenu && menuTitle) compare('菜单标题', menuTitle, titleText(menuTitle, true))
    const crumbs = field(route, 'breadcrumb')
    const mode = field(route, 'menuMode')
    if (crumbs && !(inMenu && literal(mode) === 'standalone')) {
      if (
        !ts.isArrayLiteralExpression(crumbs) ||
        crumbs.elements.some(ts.isSpreadElement) ||
        (inMenu && mode && literal(mode) === undefined)
      ) {
        report('title-review', crumbs, '面包屑的可见性或末段标题需在页面中核对。')
      } else if (crumbs.elements.length > 1) {
        const last = crumbs.elements[crumbs.elements.length - 1]
        compare('面包屑末段', last, titleText(last, true))
      }
    }
    const page = routePage(component)
    const headings = page ? pageHeadings(page, routeTitle) : []
    if (!headings.length) headings.push({ node: page ?? component, text: undefined })
    for (const heading of headings) {
      if (!heading.text && renderedTitleRoutes.has(url)) continue
      compare('页面标题', heading.node, heading.text)
    }
  })
  return issues
}
