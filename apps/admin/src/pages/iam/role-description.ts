import type { AdminRole } from '@shoppp/contracts'

const defaultDescriptions: Record<string, { original: string; summary: string }> = {
  admin: {
    original: 'Protected administrator with the complete registered permission catalog.',
    summary: 'Full access to the store admin.',
  },
  catalog_manager: {
    original: 'Manages catalog publication and reads inventory.',
    summary: 'Manages product publishing and views inventory.',
  },
  operations: {
    original: 'Runs order, inventory, audit, and operational recovery workflows.',
    summary: 'Manages orders and inventory, reviews activity and retries tasks.',
  },
  support: {
    original: 'Reads catalog, inventory, and orders.',
    summary: 'Views products, inventory and orders.',
  },
  analyst: {
    original: 'Reads and exports operational reports.',
    summary: 'Views and exports reports.',
  },
}

export function formatRoleDescription(
  role: Pick<AdminRole, 'key' | 'system' | 'description'>,
  t: (message: string) => string
) {
  const preset = defaultDescriptions[role.key]
  return role.system && preset && role.description === preset.original
    ? t(preset.summary)
    : role.description
}
