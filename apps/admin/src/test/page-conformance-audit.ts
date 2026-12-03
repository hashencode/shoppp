import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as ts from 'typescript'
import { pageTitleCases } from '../../e2e/page-title-cases'
import { auditPageSource, type ConformanceIssue } from './page-conformance-rules'
import { auditRouteTitles } from './page-conformance-titles'

function section(markdown: string, heading: string) {
  const result = markdown.split(/^## /m).find((part) => part.startsWith(heading + '\n'))
  if (!result) throw new Error(`Missing local rule section: ${heading}`)
  return result
}

export function readPagePolicy(markdown: string) {
  const normalized = markdown.replaceAll('\r\n', '\n')
  const glossary = section(normalized, '7. 商家术语表')
  const termLine = glossary
    .split('\n')
    .find((line) => line.startsWith('页面审计对中文译文逐句检查禁用词'))
  const terms = Array.from((termLine ?? '').matchAll(/`([^`]+)`/g), (match) => match[1])
  if (!terms.length) throw new Error('The audited merchant terms are missing from the glossary.')
  const oldLabels = new Set(
    glossary
      .split('\n')
      .filter((line) => line.startsWith('| ') && !/^\| (不再使用|---)/.test(line))
      .flatMap((line) => line.split('|')[1].trim().split('、'))
  )
  const exceptions = new Set(
    Array.from(
      section(normalized, '9. 自定义页例外清单').matchAll(/`(src\/pages\/[^`]+)`/g),
      (match) => match[1]
    )
  )
  return { exceptions, terms, oldLabels }
}

const messagesFile = 'src/shared/i18n/translations.ts'

export function auditMerchantTerms(
  source: string,
  policy: ReturnType<typeof readPagePolicy>
): ConformanceIssue[] {
  const file = ts.createSourceFile(messagesFile, source, ts.ScriptTarget.Latest, true)
  const catalog = file.statements
    .filter(ts.isVariableStatement)
    .flatMap((s) => [...s.declarationList.declarations])
    .find((d) => ts.isIdentifier(d.name) && d.name.text === 'zhCNMessages')?.initializer
  if (!catalog || !ts.isObjectLiteralExpression(catalog))
    throw new Error('Missing zhCNMessages dictionary.')

  const issues: ConformanceIssue[] = []
  for (const entry of catalog.properties) {
    if (!ts.isPropertyAssignment(entry) || !ts.isStringLiteralLike(entry.initializer)) {
      throw new Error(
        `Expected a literal translation in ${messagesFile} at line ${file.getLineAndCharacterOfPosition(entry.getStart()).line + 1}.`
      )
    }
    const value = entry.initializer.text.trim()
    const text = value.replace(/\{\w+\}/g, '')
    const terms = policy.terms.filter((term) =>
      term === 'ID' ? /\bIDs?\b/.test(text) : text.includes(term)
    )
    if (policy.oldLabels.has(value) && !terms.includes(value)) terms.push(value)
    if (terms.length) {
      issues.push({
        rule: 'merchant-term',
        file: messagesFile,
        line: file.getLineAndCharacterOfPosition(entry.initializer.getStart()).line + 1,
        message: `${entry.name.getText(file)} → ${value}（${terms.join('、')}）`,
      })
    }
  }
  return issues
}

export function auditPageConformance(adminRoot: string): ConformanceIssue[] {
  const read = (file: string) => readFileSync(path.join(adminRoot, file), 'utf8')
  const policy = readPagePolicy(read('docs/ai/shoppp-local-rules.md'))
  const files = readdirSync(path.join(adminRoot, 'src/pages'), {
    recursive: true,
    encoding: 'utf8',
  })
    .map((file) => file.replaceAll('\\', '/'))
    .filter(
      (file) =>
        /\.(tsx?|css)$/.test(file) &&
        !file.startsWith('templates/') &&
        !/\.(test|spec|d)\.|-test-data\.|(?:^|\/)(?:tests?|__tests__|__fixtures__|fixtures)\//.test(
          file
        )
    )
    .map((file) => 'src/pages/' + file)
  return [
    ...files.flatMap((file) => auditPageSource(file, read(file), policy.exceptions)),
    ...auditMerchantTerms(read(messagesFile), policy),
    ...auditRouteTitles(adminRoot, new Set(pageTitleCases.map((entry) => entry.route))),
  ].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.rule.localeCompare(b.rule))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const flags = process.argv.slice(2)
  if (flags.some((flag) => flag !== '--strict'))
    throw new Error('Usage: bun run qa:conformance [--strict]')
  const issues = auditPageConformance(
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
  )
  const reviews = issues.filter((issue) => issue.rule === 'title-review').length
  for (const issue of issues)
    console.log(`${issue.file}:${issue.line} [${issue.rule}] ${issue.message}`)
  console.log(`页面规范审计：${issues.length - reviews} 项违规，${reviews} 项标题待人工核对。`)
  if (issues.length) process.exitCode = 1
}
