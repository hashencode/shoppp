<script setup lang="ts">
export interface AccordionSectionItem {
  id: string;
  title: string;
  paragraphs?: readonly string[];
  specs?: readonly { label: string; value: string }[];
  defaultOpen?: boolean;
}

const props = defineProps<{
  sections: readonly AccordionSectionItem[];
}>();

const openIds = ref<Set<string>>(
  new Set(props.sections.filter((s) => s.defaultOpen).map((s) => s.id)),
);

function toggle(id: string): void {
  const next = new Set(openIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  openIds.value = next;
}
</script>

<template>
  <div v-if="sections.length" class="sf-accordion" data-sf-details-accordion>
    <div v-for="section in sections" :key="section.id" class="sf-accordion-item">
      <button
        type="button"
        class="sf-accordion-trigger"
        :aria-expanded="openIds.has(section.id)"
        :aria-controls="`sf-acc-panel-${section.id}`"
        @click="toggle(section.id)"
      >
        <span>{{ section.title }}</span>
        <span class="sf-accordion-plus" aria-hidden="true">
          {{ openIds.has(section.id) ? "−" : "+" }}
        </span>
      </button>
      <div
        :id="`sf-acc-panel-${section.id}`"
        class="sf-accordion-panel-wrap"
        :class="{ 'is-open': openIds.has(section.id) }"
        :aria-hidden="!openIds.has(section.id)"
      >
        <div class="sf-accordion-panel">
          <p v-for="(paragraph, idx) in section.paragraphs ?? []" :key="idx" class="sf-accordion-p">
            {{ paragraph }}
          </p>
          <dl v-if="section.specs?.length" class="sf-accordion-specs">
            <div v-for="spec in section.specs" :key="spec.label" class="sf-accordion-spec-row">
              <dt>{{ spec.label }}</dt>
              <dd>{{ spec.value }}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sf-accordion {
  border-top: 1px solid var(--sf-border-hairline, rgba(17, 17, 17, 0.1));
}

.sf-accordion-item {
  border-bottom: 1px solid var(--sf-border-hairline, rgba(17, 17, 17, 0.1));
}

.sf-accordion-trigger {
  width: 100%;
  min-height: 52px;
  padding: 14px 0;
  border: 0;
  background: transparent;
  color: var(--sf-ink-primary, #111111);
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.9375rem;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

.sf-accordion-plus {
  font-size: 1.125rem;
  font-weight: 400;
  color: var(--sf-ink-muted, #767676);
  line-height: 1;
}

.sf-accordion-panel-wrap {
  display: grid;
  grid-template-rows: 0fr;
  opacity: 0;
  transition:
    grid-template-rows 220ms ease,
    opacity 220ms ease;
}

.sf-accordion-panel-wrap.is-open {
  grid-template-rows: 1fr;
  opacity: 1;
}

.sf-accordion-panel {
  overflow: hidden;
  padding: 0;
  color: var(--sf-ink-secondary, #525252);
  font-size: 0.875rem;
  line-height: 1.65;
}

.sf-accordion-panel-wrap.is-open .sf-accordion-panel {
  padding-bottom: 20px;
}

.sf-accordion-p {
  margin: 0 0 10px;
}

.sf-accordion-p:last-child {
  margin-bottom: 0;
}

.sf-accordion-specs {
  margin: 0;
  display: grid;
  gap: 8px;
}

.sf-accordion-spec-row {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr);
  gap: 12px;
}

.sf-accordion-spec-row dt {
  color: var(--sf-ink-muted, #767676);
  font-weight: 500;
}

.sf-accordion-spec-row dd {
  margin: 0;
  color: var(--sf-ink-primary, #111111);
}
</style>
