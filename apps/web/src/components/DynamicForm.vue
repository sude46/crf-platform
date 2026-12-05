<script setup lang="ts">
import { computed, watch } from 'vue';
import {
  mergeWithSchema,
  STAGE_LABELS,
  validateSections,
  type FieldError,
  type SectionSchema,
  type StageKey,
} from '@crf/shared';
import DynamicField from './DynamicField.vue';

const props = withDefaults(
  defineProps<{
    sections: SectionSchema[];
    stage?: StageKey | 'all';
    disabled?: boolean;
  }>(),
  { stage: 'all', disabled: false },
);

const model = defineModel<Record<string, unknown>>({ required: true });

const visibleSections = computed(() =>
  props.stage === 'all'
    ? props.sections
    : props.sections.filter((section) => section.stageScope.includes(props.stage as StageKey)),
);

function ensureData(): void {
  const current = model.value ?? {};
  const merged = mergeWithSchema(props.sections, current);
  Object.assign(current, merged);
}

watch(() => props.sections, ensureData, { immediate: true, deep: true });

function sectionObject(section: SectionSchema): Record<string, unknown> {
  const value = model.value[section.key];
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  const created: Record<string, unknown> = {};
  model.value[section.key] = created;
  return created;
}

function sectionRows(section: SectionSchema): Record<string, unknown>[] {
  const value = model.value[section.key];
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

function addRow(section: SectionSchema): void {
  const row: Record<string, unknown> = {};
  for (const field of section.fields) {
    row[field.key] =
      field.defaultValue !== undefined
        ? field.defaultValue
        : field.type === 'checkbox'
          ? []
          : null;
  }
  const list = model.value[section.key];
  if (Array.isArray(list)) {
    list.push(row);
  }
}

function removeRow(section: SectionSchema, index: number): void {
  const list = model.value[section.key];
  if (Array.isArray(list)) {
    list.splice(index, 1);
  }
}

function validate(): FieldError[] {
  return validateSections(
    props.sections,
    model.value,
    props.stage === 'all' ? undefined : props.stage,
  );
}

defineExpose({ validate });
</script>

<template>
  <div class="dynamic-form">
    <el-form label-position="top" @submit.prevent>
      <section
        v-for="section in visibleSections"
        :key="section.key"
        class="form-section"
      >
        <header class="section-header">
          <div>
            <h3>{{ section.title }}</h3>
            <p v-if="section.description">{{ section.description }}</p>
          </div>
          <div class="section-meta">
            <el-tag
              v-for="stage in section.stageScope"
              :key="stage"
              size="small"
              effect="plain"
            >
              {{ STAGE_LABELS[stage] }}
            </el-tag>
            <el-tag v-if="section.repeatable" size="small" type="warning">
              可重复
            </el-tag>
          </div>
        </header>

        <template v-if="section.repeatable">
          <div
            v-for="(row, index) in sectionRows(section)"
            :key="index"
            class="repeat-row"
          >
            <div class="repeat-row-header">
              <span>第 {{ index + 1 }} 条</span>
              <el-button
                v-if="!disabled"
                text
                type="danger"
                size="small"
                @click="removeRow(section, index)"
              >
                删除
              </el-button>
            </div>
            <div class="field-grid">
              <DynamicField
                v-for="field in section.fields"
                :key="field.key"
                :field="field"
                :data="row"
                :disabled="disabled"
              />
            </div>
          </div>
          <el-button
            v-if="!disabled"
            class="add-row"
            plain
            @click="addRow(section)"
          >
            添加一条{{ section.title }}
          </el-button>
        </template>

        <div v-else class="field-grid">
          <DynamicField
            v-for="field in section.fields"
            :key="field.key"
            :field="field"
            :data="sectionObject(section)"
            :disabled="disabled"
          />
        </div>
      </section>

      <el-empty
        v-if="visibleSections.length === 0"
        description="当前阶段暂无字段"
      />
    </el-form>
  </div>
</template>

<style scoped>
.form-section {
  padding: 18px 20px 4px;
  margin-bottom: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
}

.section-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border);
}

.section-header h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.section-header p {
  margin: 5px 0 0;
  color: var(--text-muted);
  font-size: 12px;
}

.section-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  justify-content: flex-end;
}

.field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 24px;
}

.repeat-row {
  padding: 14px 16px 0;
  margin-bottom: 12px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius);
  background: var(--surface-muted);
}

.repeat-row-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  color: var(--text-secondary);
  font-size: 12px;
}

.add-row {
  margin-bottom: 18px;
}

@media (max-width: 900px) {
  .field-grid {
    grid-template-columns: 1fr;
  }
}
</style>
