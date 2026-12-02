import { ADMIN_PERMISSION_CATALOG, type AdminPermission } from '@shoppp/contracts'
import { Button, Checkbox, Input, Space, Tooltip, Tree, Typography } from 'antd'
import type { TreeDataNode } from 'antd'
import { FoldVertical, UnfoldVertical } from 'lucide-react'
import React, { useState } from 'react'
import { useI18n } from '../../shared/contexts/i18n-context'

void React

const descriptions: Partial<Record<AdminPermission, string>> = {
  'identity.read': 'View store details and brand assets.',
  'identity.write': 'Manage store details and brand assets.',
  'policies.read': 'View store policies.',
  'content.read': 'View storefront pages and articles.',
  'themes.read': 'View store themes and design drafts.',
  'themes.write': 'Create and edit store designs.',
  'themes.approve': 'Approve store designs and theme upgrades.',
  'themes.publish': 'Publish approved designs and restore previous versions.',
}

type PermissionTreeProps = {
  disabled?: boolean
  onChange?: (value: AdminPermission[]) => void
  permitted: readonly AdminPermission[]
  value?: readonly AdminPermission[]
}

export const PermissionTree = ({
  disabled = false,
  onChange,
  permitted,
  value = [],
}: PermissionTreeProps) => {
  const { t } = useI18n()
  const entries = ADMIN_PERMISSION_CATALOG.filter((entry) => permitted.includes(entry.key)).map(
    (entry) => ({
      ...entry,
      description: descriptions[entry.key] ?? entry.description,
    })
  )
  const [search, setSearch] = useState('')
  const query = search.trim().toLocaleLowerCase()
  const visibleEntries = query
    ? entries.filter((entry) =>
        `${entry.key} ${t(entry.label)} ${t(entry.description)} ${t(entry.category)}`
          .toLocaleLowerCase()
          .includes(query)
      )
    : entries
  const categories = [...new Set(visibleEntries.map((entry) => entry.category))]
  const groups = categories.map((category) => {
    const children = visibleEntries.filter((entry) => entry.category === category)
    return {
      key: `category:${category}`,
      category,
      children,
      checkedCount: children.filter((entry) => value.includes(entry.key)).length,
    }
  })
  const categoryKeys = groups.map((group) => group.key)
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>(() => {
    const granted = groups.filter((group) => group.checkedCount > 0)
    return granted.length && granted.length < groups.length
      ? granted.map((group) => group.key)
      : categoryKeys.slice(0, 1)
  })
  const selected = visibleEntries.filter((entry) => value.includes(entry.key))
  const changeVisible = (keys: React.Key[]) => {
    if (disabled) return
    const visible = new Set(visibleEntries.map((entry) => entry.key))
    onChange?.(
      entries
        .filter(({ key }) => (visible.has(key) ? keys.includes(key) : value.includes(key)))
        .map(({ key }) => key)
    )
  }
  const treeData: TreeDataNode[] = groups.map((group) => ({
    key: group.key,
    disableCheckbox: disabled,
    title: (
      <Space>
        <span className="font-medium capitalize">{t(group.category)}</span>
        <Typography.Text type="secondary">
          {group.checkedCount}/{group.children.length}
        </Typography.Text>
      </Space>
    ),
    children: group.children.map((entry) => ({
      key: entry.key,
      disableCheckbox: disabled,
      title: <span title={t(entry.description)}>{t(entry.label)}</span>,
    })),
  }))
  // Disabled checkboxes stop Ant Design's parent conduction. Project the stored
  // readonly values explicitly; editable parent/child interaction stays library-owned.
  const readonlyCheckedKeys = {
    checked: [
      ...selected.map((entry) => entry.key),
      ...groups
        .filter((group) => group.checkedCount === group.children.length)
        .map((group) => group.key),
    ],
    halfChecked: groups
      .filter((group) => group.checkedCount > 0 && group.checkedCount < group.children.length)
      .map((group) => group.key),
  }

  return (
    <div className="space-y-3">
      <Input
        allowClear
        disabled={false}
        aria-label={t('Search permissions')}
        placeholder={t('Search permissions')}
        value={search}
        onChange={(event) => {
          const nextSearch = event.target.value
          setSearch(nextSearch)
          if (nextSearch.trim())
            setExpandedKeys([...new Set(entries.map((entry) => `category:${entry.category}`))])
        }}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Checkbox
          disabled={disabled || !visibleEntries.length}
          checked={visibleEntries.length > 0 && selected.length === visibleEntries.length}
          indeterminate={selected.length > 0 && selected.length < visibleEntries.length}
          onChange={(event) =>
            changeVisible(event.target.checked ? visibleEntries.map(({ key }) => key) : [])
          }
        >
          {query ? t('Select matching permissions') : t('Select all permissions')}
        </Checkbox>
        <Space size={0}>
          <Tooltip title={t('Expand all')}>
            <Button
              type="text"
              icon={<UnfoldVertical size={16} aria-hidden />}
              aria-label={t('Expand all')}
              disabled={false}
              onClick={() => setExpandedKeys(categoryKeys)}
            />
          </Tooltip>
          <Tooltip title={t('Collapse all')}>
            <Button
              type="text"
              icon={<FoldVertical size={16} aria-hidden />}
              aria-label={t('Collapse all')}
              disabled={false}
              onClick={() => setExpandedKeys([])}
            />
          </Tooltip>
        </Space>
      </div>
      {query && !visibleEntries.length ? (
        <Typography.Text type="secondary">{t('No matching permissions')}</Typography.Text>
      ) : null}
      <Tree
        aria-label={t('Role permissions')}
        checkable
        disabled={false}
        checkStrictly={disabled}
        selectable={false}
        showLine={{ showLeafIcon: false }}
        virtual={false}
        treeData={treeData}
        checkedKeys={disabled ? readonlyCheckedKeys : selected.map((entry) => entry.key)}
        expandedKeys={expandedKeys}
        onExpand={setExpandedKeys}
        onCheck={(checkedKeys) => {
          if (Array.isArray(checkedKeys)) changeVisible(checkedKeys)
        }}
      />
    </div>
  )
}
