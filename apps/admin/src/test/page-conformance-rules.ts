import { posix as path } from 'node:path'
import postcss from 'postcss'
import ts from 'typescript'

export type ConformanceIssue = { rule: string; file: string; line: number; message: string }

const literalColor = /#(?:[a-f\d]{8}|[a-f\d]{6}|[a-f\d]{4}|[a-f\d]{3})(?![\w-])|\brgba?\s*\(/i
const paintProperty = /(?:color|shadow)$|^(?:background|backgroundImage|fill|stroke)$/i
const borderShorthand =
  /^(?:outline|border(?:Top|Right|Bottom|Left|Inline(?:Start|End)?|Block(?:Start|End)?)?)$/
const borderKeywords = new Set(
  'thin medium thick none hidden dotted dashed solid double groove ridge inset outset auto inherit initial unset revert'.split(
    ' '
  )
)

function hasBorderColor(value: ts.Expression) {
  if (
    /\bcolor[A-Z]|\bcurrentcolor\b|\bvar\(--[^)]*color|\b(?:hsla?|hwb|lab|lch|oklab|oklch|color(?:-mix)?)\(/i.test(
      value.getText()
    )
  )
    return true
  // Widths, line styles and global keywords are the other plain words allowed in a border shorthand.
  return (
    ts.isStringLiteralLike(value) &&
    value.text
      .toLowerCase()
      .split(/\s+/)
      .some((part) => /^[a-z]+$/.test(part) && !borderKeywords.has(part))
  )
}

function importsTemplate(file: string, specifier: string) {
  const target = specifier.startsWith('.')
    ? path.join(path.dirname(file), specifier)
    : path.normalize(specifier.replace(/^@\//, 'src/').replace(/^\//, ''))
  return /^(?:src\/)?pages\/templates(?:\/|$)/.test(target)
}

function stringValuesMatch(node: ts.Node, pattern: RegExp): boolean {
  if (
    ts.isStringLiteralLike(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddle(node) ||
    ts.isTemplateTail(node)
  ) {
    return pattern.test(node.text.replace(/url\([^)]*\)/gi, ''))
  }
  return ts.forEachChild(node, (child) => stringValuesMatch(child, pattern) || undefined) ?? false
}

function jsxValue(attributes: ts.JsxAttributes, name: string): ts.Node | undefined {
  const attribute = attributes.properties.find(
    (item): item is ts.JsxAttribute => ts.isJsxAttribute(item) && item.name.getText() === name
  )
  const value = attribute?.initializer
  return value && ts.isJsxExpression(value) ? value.expression : value
}

export function auditPageSource(
  file: string,
  text: string,
  exceptions: ReadonlySet<string>
): ConformanceIssue[] {
  const issues: ConformanceIssue[] = []
  // Reference pages are owned by the pinned template, and test fixtures can contain violations.
  if (
    !file.startsWith('src/pages/') ||
    file.startsWith('src/pages/templates/') ||
    /\.(test|spec)\.[jt]sx?$/.test(file)
  )
    return issues
  if (file.endsWith('.css')) {
    if (!exceptions.has(file))
      issues.push({ rule: 'page-css', file, line: 1, message: '页面专用 CSS 未登记为例外。' })
    postcss.parse(text, { from: file }).walkDecls((decl) => {
      if (literalColor.test(decl.value.replace(/url\([^)]*\)/gi, ''))) {
        issues.push({
          rule: 'hardcoded-style',
          file,
          line: decl.source!.start!.line,
          message: `CSS 属性 ${decl.prop} 使用了固定颜色。`,
        })
      }
    })
    return issues
  }
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const customRecipes = new Set(['CustomPageRecipe'])
  const typography = new Set(['Typography'])
  const titles = new Set<string>()

  const report = (node: ts.Node, rule: string, message: string) => {
    const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1
    issues.push({ rule, file, line, message })
  }

  function visit(node: ts.Node) {
    if (ts.isImportSpecifier(node)) {
      const original = (node.propertyName ?? node.name).text
      if (original === 'CustomPageRecipe') customRecipes.add(node.name.text)
      if (original === 'Typography') typography.add(node.name.text)
    }
    if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      typography.has(node.initializer.getText()) &&
      ts.isObjectBindingPattern(node.name)
    ) {
      for (const item of node.name.elements) {
        if ((item.propertyName ?? item.name).getText() === 'Title') titles.add(item.name.getText())
      }
    }
    const specifier =
      ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
        ? node.moduleSpecifier
        : ts.isCallExpression(node) &&
            (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
              (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
          ? node.arguments[0]
          : undefined
    if (specifier && ts.isStringLiteralLike(specifier) && importsTemplate(file, specifier.text)) {
      report(specifier, 'template-dependency', `业务页面引用模板示例 ${specifier.text}。`)
    }

    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source)
      if (!exceptions.has(file) && (customRecipes.has(tag) || tag.endsWith('.CustomPageRecipe'))) {
        report(node, 'custom-page', '使用 CustomPageRecipe 的文件未登记为例外。')
      }
      if (
        titles.has(tag) ||
        (ts.isPropertyAccessExpression(node.tagName) &&
          node.tagName.name.text === 'Title' &&
          typography.has(node.tagName.expression.getText()))
      ) {
        const level = jsxValue(node.attributes, 'aria-level') ?? jsxValue(node.attributes, 'level')
        if (
          !level ||
          ((ts.isNumericLiteral(level) || ts.isStringLiteral(level)) && level.text === '1')
        ) {
          report(node, 'page-heading', '使用统一页头呈现主标题。')
        }
      }
    }
    if (ts.isPropertyAssignment(node) || ts.isShorthandPropertyAssignment(node)) {
      const name = ts.isStringLiteral(node.name) ? node.name.text : node.name.getText()
      const attribute = ts.findAncestor(node, ts.isJsxAttribute)
      const isInline = attribute?.name.getText() === 'style'
      const paintedBorder =
        borderShorthand.test(name) &&
        ts.isPropertyAssignment(node) &&
        hasBorderColor(node.initializer)
      if (
        (isInline && (paintProperty.test(name) || paintedBorder)) ||
        ((isInline || paintProperty.test(name) || borderShorthand.test(name)) &&
          ts.isPropertyAssignment(node) &&
          stringValuesMatch(node.initializer, literalColor))
      ) {
        report(node, 'hardcoded-style', `属性 ${name} 设置了行内颜色、阴影或固定颜色。`)
      }
    }
    if (ts.isJsxAttribute(node) && node.initializer) {
      const name = node.name.getText()
      if (
        (name === 'className' || paintProperty.test(name)) &&
        stringValuesMatch(node.initializer, literalColor)
      ) {
        report(node, 'hardcoded-style', `属性 ${name} 使用了固定颜色。`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return issues
}
