import { describe, expect, it } from '@rstest/core'
import { auditMerchantTerms, readPagePolicy } from './page-conformance-audit'

const rules = [
  '## 7. 商家术语表',
  '| 不再使用 | 改为 |',
  '| --- | --- |',
  '| 导航 | 导航菜单 |',
  '页面审计对中文译文逐句检查禁用词：`ID`、`绑定`。',
  '## 9. 自定义页例外清单',
  '| 导航 | `src/pages/navigation.tsx`、`src/pages/navigation.css` |',
  '## 10. 其他',
  '`src/pages/other.tsx`',
].join('\r\n')
describe('merchant page policy', () => {
  it('reads exact exception paths from the exception register only', () => {
    expect([...readPagePolicy(rules).exceptions]).toEqual([
      'src/pages/navigation.tsx',
      'src/pages/navigation.css',
    ])
  })
  it('checks Chinese values and whole legacy labels, ignoring keys and interpolation slots', () => {
    const source = `const zhCNMessages = {
      'ID': '编号 {ID}',
      Menu: '导航菜单',
      Old: '导航',
      Route: '绑定任务ID',
      Guid: 'UUID',
    }`
    const issues = auditMerchantTerms(source, readPagePolicy(rules))
    expect(issues.map((issue) => issue.line)).toEqual([4, 5])
    expect(issues[1].message).toContain('ID、绑定')
  })
})
