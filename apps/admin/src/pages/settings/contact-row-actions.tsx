import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined } from '@ant-design/icons'
import { Button, Space } from 'antd'
import React from 'react'
import { useI18n } from '../../shared/contexts/i18n-context'

void React

export const ContactRowActions = ({
  index,
  count,
  disabled,
  removeLabel,
  onMove,
  onRemove,
}: {
  index: number
  count: number
  disabled: boolean
  removeLabel: string
  onMove: (offset: -1 | 1) => void
  onRemove: () => void
}) => {
  const { t } = useI18n()
  return (
    <Space size={4}>
      <Button
        type="text"
        aria-label={t('Move up')}
        icon={<ArrowUpOutlined />}
        disabled={disabled || index === 0}
        onClick={() => onMove(-1)}
      />
      <Button
        type="text"
        aria-label={t('Move down')}
        icon={<ArrowDownOutlined />}
        disabled={disabled || index === count - 1}
        onClick={() => onMove(1)}
      />
      <Button
        type="text"
        aria-label={removeLabel}
        icon={<DeleteOutlined />}
        disabled={disabled}
        danger
        onClick={onRemove}
      />
    </Space>
  )
}
