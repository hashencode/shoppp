import { describe, expect, it } from '@rstest/core'
import { auditPageSource } from './page-conformance-rules'

const file = 'src/pages/demo/demo.tsx'
const exceptions = new Set<string>()
const rules = (source: string) =>
  auditPageSource(file, source, exceptions).map((issue) => issue.rule)

describe('business page conformance', () => {
  it('reports custom page uses by source position and honors exact file exceptions', () => {
    const source =
      "import { CustomPageRecipe as Page } from '../../shared/template-kit'\nexport const Demo = () => <Page />"
    expect(auditPageSource(file, source, exceptions)).toEqual([
      expect.objectContaining({ rule: 'custom-page', file, line: 2 }),
    ])
    expect(auditPageSource(file, source, new Set([file]))).toEqual([])
    expect(auditPageSource('src/pages/templates/demo.tsx', source, exceptions)).toEqual([])
    expect(auditPageSource('src/pages/demo/demo.browser.test.tsx', source, exceptions)).toEqual([])
  })

  it('restricts imports to templates regardless of local path hops or import syntax', () => {
    expect(
      rules(`
      import type { Input } from '../templates/form/api'
      export { Table } from '../other/../templates/list/table'
      const Example = lazy(() => import('@/pages/templates/form/example'))
      const code = require('src/pages/templates')
      const valid = import('../templates-v2/table')
      const backend = '/api/templates'
    `)
    ).toEqual(Array(4).fill('template-dependency'))
  })

  it('allows only registered CSS files and checks their declarations independently', () => {
    const css = 'src/pages/demo/page.css'
    const source =
      '#abc { border: 1px solid var(--divider); fill: url(#abc); }\n.icon { color: #fff; }'
    expect(auditPageSource(css, source, exceptions).map(({ rule }) => rule)).toEqual([
      'page-css',
      'hardcoded-style',
    ])
    expect(auditPageSource(css, source, new Set([css]))).toEqual([
      expect.objectContaining({ rule: 'hardcoded-style', line: 2 }),
    ])
  })

  it('recognizes inline paint, utility classes and ignores merchant-entered colors', () => {
    expect(
      rules(`
      const colorHelp = 'Enter #fff or rgb()'
      const widget = <div className="text-[#123456]" style={{ color: token.colorText, boxShadow: shadow, width: 20 } as React.CSSProperties} />
      const svg = <path fill="rgb(10, 20, 30)" />
      const input = <ColorPicker value={value || '#000000'} placeholder="#123456" />
      const css = { lineColor: '#fff' }
      const thumb = <path fill="url(#abc)" />
      const border = <div style={active ? { borderTop: \`1px solid \${token.colorBorder}\` } : { border: 'none' }} />
      const classes = <div className={\`bg-[#abc] \${state}\`} />
    `)
    ).toEqual(Array(7).fill('hardcoded-style'))
  })

  it('checks default and explicitly first-level Ant titles, leaving section headings alone', () => {
    expect(
      rules(`
      import { Typography as T } from 'antd'
      const { Title: Heading } = T
      const layout = <><Heading /><T.Title level={1}>Page</T.Title><T.Title level={5}>Section</T.Title></>
    `)
    ).toEqual(['page-heading', 'page-heading'])
  })

  it('distinguishes colored inline borders from widths and line styles', () => {
    expect(
      rules(
        `<div style={{ border: '1px solid rebeccapurple', borderTop: 'thick dashed', outline: 'solid hsl(0 0% 100%)' }} />`
      )
    ).toEqual(['hardcoded-style', 'hardcoded-style'])
  })
})
