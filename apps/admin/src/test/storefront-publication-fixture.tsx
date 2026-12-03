import React from 'react'
import type { StorefrontPublication, StorefrontPublicationContext } from '@shoppp/contracts'
import { editorContext } from '../../../storefront/tests/fixtures/editor-context'
import { EditorReviewPanel } from '../pages/storefront/theme-editor/review-panel'
import { usePublicationStatus } from '../pages/storefront/theme-editor/use-publication-status'

void React
export const draft = editorContext.draft
export const identity = {
  catalogReleaseId: 'catalog-approved',
  catalogManifestDigest: 'a'.repeat(64),
  catalogSourceDigest: 'b'.repeat(64),
  experienceSnapshotId: 'snapshot-approved',
  snapshotDigest: 'c'.repeat(64),
  contactVersion: 'd'.repeat(64),
  experienceVersion: draft.version,
  themeId: draft.themeId,
  themeVersion: draft.themeVersion,
  platformContractVersion: '1.0.0',
}

export function publication(overrides: Partial<StorefrontPublication> = {}): StorefrontPublication {
  return {
    id: 'publication-request',
    environment: 'staging',
    identity,
    operation: 'publish',
    status: 'queued',
    expectedActivePublicationId: null,
    rollbackOf: null,
    restoreWorkerVersionId: null,
    createdAt: draft.createdAt,
    updatedAt: draft.updatedAt,
    createdBy: 'operator',
    reason: 'Publish reviewed design',
    correlationId: null,
    failureCode: null,
    runId: null,
    runAttempt: null,
    sourceCommit: null,
    receipt: null,
    ...overrides,
  }
}

export function published(overrides: Partial<StorefrontPublication> = {}): StorefrontPublication {
  return publication({
    status: 'succeeded',
    receipt: {
      environment: 'staging',
      identity: overrides.identity ?? identity,
      workerVersionId: 'worker-live',
      deploymentId: 'deployment-live',
      artifactDigest: 'e'.repeat(64),
      reportDigest: 'f'.repeat(64),
      observedAt: draft.createdAt,
    },
    ...overrides,
  })
}

export function publicationContext(): StorefrontPublicationContext {
  return {
    environment: 'staging',
    approval: {
      id: identity.experienceSnapshotId,
      sourceDraftId: draft.id,
      sourceDraftVersion: draft.version,
      sourceValidationId: 'validation-approved',
      contentDigest: identity.snapshotDigest,
      identity,
    },
    active: { publication: null, verification: 'none', checkedAt: draft.createdAt },
    publications: [],
  }
}

export function SavedDesignReview({
  dirty = false,
  enabled = true,
  previewCatalog,
}: {
  dirty?: boolean
  enabled?: boolean
  previewCatalog?: string
}) {
  const status = usePublicationStatus(draft.id, draft.id, enabled)
  if (!status.context && !status.error) return null
  return (
    <EditorReviewPanel
      open
      onClose={() => {}}
      draft={draft}
      releaseId={previewCatalog ?? ''}
      dirty={dirty}
      canWrite={false}
      canPreview={!!previewCatalog}
      canSave={false}
      save={async () => undefined}
      sourcesLoaded
      sourceReady={!!previewCatalog}
      sourceError={null}
      retrySource={() => {}}
      onSelect={() => {}}
      missingReferenceLabel={() => undefined}
      publication={status}
      onWorking={() => {}}
    />
  )
}
