import type { FormMode } from '../../routes/form-route-contract'

export const policyRefreshChannel = { channelName: 'settings-policies', eventType: 'policy-saved' }
export const policyFormPath = (mode: FormMode, fromSetupGuide: boolean, id?: string) => {
  const query = new URLSearchParams({ mode })
  if (id) query.set('id', id)
  if (fromSetupGuide) query.set('from', 'setup-guide')
  return `/settings/policies/form?${query}`
}
