import { describe, expect, it } from '@rstest/core'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { auditRouteTitles } from './page-conformance-titles'

function audit(routes: string[], page: string, renderedTitles = new Set<string>()) {
  const root = mkdtempSync(join(tmpdir(), 'shoppp-title-audit-'))
  try {
    for (const dir of ['src/routes', 'src/pages']) mkdirSync(join(root, dir), { recursive: true })
    writeFileSync(
      join(root, 'src/routes/routes.config.ts'),
      'export const routes = [\n' + routes.join(',\n') + '\n]'
    )
    writeFileSync(join(root, 'src/pages/page.tsx'), page)
    return auditRouteTitles(root, renderedTitles)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function route(url: string, fields: string, name = 'Page') {
  return `{ path: '${url}', ${fields}, component: () => lazyPage(() => import('../pages/page').then(m => ({ default: m.${name} }))) }`
}

describe('route title conformance', () => {
  it('defers only covered dynamic page headings to render tests, retaining other failures', () => {
    const issues = audit(
      [
        route('/orders', "inMenu: true, title: 'Orders', menuTitle: 'Products'"),
        route('/new', "inMenu: true, title: 'Orders'"),
        route('/static', "inMenu: true, title: 'Orders'", 'Wrong'),
      ],
      `export const Page = () => <h1>{name}</h1>
       export const Wrong = () => <h1>{t('Products')}</h1>`,
      new Set(['/orders', '/static'])
    )
    expect(issues.map(({ rule, message }) => [rule, message.split(' ')[0]])).toEqual([
      ['title-mismatch', '/orders'],
      ['title-review', '/new'],
      ['title-mismatch', '/static'],
    ])
  })

  it('compares rendered menu, breadcrumb and list title with route metadata and locates each issue', () => {
    const issues = audit(
      [
        route(
          '/products',
          "inMenu: true, title: 'Catalog', menuTitle: 'Products', breadcrumb: ['Home', 'Products']"
        ),
      ],
      "export const Page = () => {\n const spec = {pageTitle: t('Products')}; return <StandardListPageRecipe spec={spec} /> }"
    )
    expect(issues.map(({ rule, file, line }) => [rule, file, line])).toEqual([
      ['title-mismatch', 'src/routes/routes.config.ts', 2],
      ['title-mismatch', 'src/routes/routes.config.ts', 2],
      ['title-mismatch', 'src/pages/page.tsx', 2],
    ])
    expect(issues.map(({ message }) => message.split('与路由')[0])).toEqual([
      '/products 菜单标题',
      '/products 面包屑末段',
      '/products 页面标题',
    ])
  })

  it('ignores unrelated pageTitle properties and keeps unresolved list specs for review', () => {
    const issues = audit(
      [route('/orders', "inMenu: true, title: 'Orders'")],
      `export const Page = () => {
         const modalSpec = {pageTitle: t('Products')};
         return <><ModalListPageRecipe spec={modalSpec} /><StandardListPageRecipe spec={useOrdersSpec()} /></>
       }`
    )
    expect(issues).toEqual([expect.objectContaining({ rule: 'title-review' })])
  })

  it('reports only mismatching locales, including an untranslated JSX title', () => {
    const issues = audit(
      [
        route(
          '/detail',
          "inMenu: true, title: 'View', menuTitle: 'Inspect'"
        ),
      ],
      'export const Page = () => <CustomPageRecipe title={"View"} />'
    )
    expect(issues).toHaveLength(2)
    expect(issues[0].message).toContain('en-US')
    expect(issues[0].message).not.toContain('zh-CN')
    expect(issues[1].message).toContain('zh-CN')
    expect(issues[1].message).not.toContain('en-US')
  })

  it('follows the named export, ignores hidden breadcrumbs and uses the custom recipe fallback', () => {
    const issues = audit(
      [
        route(
          '/orders',
          "inMenu: true, title: 'Orders', menuMode: 'standalone', breadcrumb: ['Home', 'Hidden']",
          'List'
        ),
        route('/orders/:id', "inMenu: false, title: 'Order', menuTitle: 'Hidden'", 'Detail'),
      ],
      `export const List = () => <CustomPageRecipe><Card title="Unrelated" /></CustomPageRecipe>
       export const Detail = () => <h1>{order.reference}</h1>`
    )
    expect(issues).toEqual([
      expect.objectContaining({
        rule: 'title-review',
        message: expect.stringContaining('/orders/:id'),
      }),
    ])
  })

  it('keeps state-specific and unresolved titles visible for review', () => {
    const issues = audit(
      [
        route('/form', "inMenu: false, title: 'Product'", 'Form'),
        route('/pages', "inMenu: true, title: 'Pages'", 'Pages'),
        route('/articles', "inMenu: true, title: 'Articles'", 'Articles'),
        route('/hidden', "inMenu: true, title: 'Orders'", 'Hidden'),
      ],
      `export const Form = () => <PageHeaderWithBack title={t('New product')} />
       export const Pages = () => <ContentList kind="page" />
       export const Articles = () => <ContentList kind="article" />
       export const Hidden = () => <CustomPageRecipe titleHidden />`
    )
    expect(issues.map(({ rule }) => rule)).toEqual(Array(4).fill('title-review'))
  })

  it('uses the route title for the settings layout and still checks the menu label', () => {
    const issues = audit(
      [
        route(
          '/settings/contact',
          "inMenu: true, title: 'Contact information', menuTitle: 'Contact settings'"
        ),
      ],
      'export const Page = () => <SettingsFormLayout><Form /></SettingsFormLayout>'
    )
    expect(issues).toEqual([
      expect.objectContaining({
        rule: 'title-mismatch',
        message: expect.stringContaining('菜单标题'),
      }),
    ])
  })
})
