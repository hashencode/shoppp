// Shoppp: Use the active admin locale for labels, actions and accessible names.
import { ArrowLeft } from 'lucide-react'
import { Space, Typography } from 'antd'
import React, { type ReactNode } from 'react'
import { useI18n } from '../contexts/i18n-context'

void React

type FormPageHeaderProps = {
  title: ReactNode
  onBack: () => void
}

export const FormPageHeader = ({ title, onBack }: FormPageHeaderProps) => {
  const { t } = useI18n()
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        className="inline-flex shrink-0 cursor-pointer"
        onClick={onBack}
        aria-label={t('Back')}
      >
        <ArrowLeft className="ax-breadcrumb__back-icon" size={24} strokeWidth={2} aria-hidden />
      </button>
      <Space size={0}>
        <Typography.Title level={4} className="!mb-0">
          {title}
        </Typography.Title>
      </Space>
    </div>
  )
}

export type PageHeaderWithBackProps = FormPageHeaderProps
export const PageHeaderWithBack = FormPageHeader
