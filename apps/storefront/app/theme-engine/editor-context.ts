import { inject, type Ref, type InjectionKey } from "vue";
import type { SectionInstance } from '@shoppp/contracts';
import { visibleBlockId } from './section-blocks';

export const storefrontEditorModeKey = Symbol("storefront-editor-mode") as InjectionKey<boolean>;
export const storefrontEditorSelectionKey = Symbol("storefront-editor-selection") as InjectionKey<Readonly<Ref<string | undefined>>>;
export const storefrontEditorPathKey = Symbol("storefront-editor-path") as InjectionKey<Readonly<Ref<string | undefined>>>;
export function useStorefrontEditorBlockId(section: () => SectionInstance) {
  const enabled = inject(storefrontEditorModeKey, false);
  return (type: string, index = 0) => enabled ? visibleBlockId(section(), type, index) : undefined;
}
