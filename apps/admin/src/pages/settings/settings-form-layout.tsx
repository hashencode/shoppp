import { Typography } from 'antd'
import React, { type PropsWithChildren } from 'react'
import { useRoutePageMeta } from '../../shared/layout/route-page-meta-context'

void React

export const SettingsFormLayout = ({ children }: PropsWithChildren) => {
  const title = useRoutePageMeta()?.title
  return (
    <div className="space-y-4 pb-20">
      {title && (
        <Typography.Title level={4} className="!mb-1">
          {title}
        </Typography.Title>
      )}
      {children}
    </div>
  )
}
