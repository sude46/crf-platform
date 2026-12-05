<script setup lang="ts">
import { computed, watch } from 'vue';
import type { FieldSchema, SectionSchema } from '@crf/shared';
import RuleBuilder, { type RuleFieldOption } from './RuleBuilder.vue';

const props = defineProps<{
  field: FieldSchema;
  sections: SectionSchema[];
}>();

const emit = defineEmits<{ remove: [] }>();

const fieldTypes = [
  { value: 'text', label: '单行文本' },
  { value: 'textarea', label: '多行文本' },
  { value: 'number', label: '数字' },
  { value: 'date', label: '日期' },
  { value: 'datetime', label: '日期时间' },
  { value: 'radio', label: '单选' },
  { value: 'checkbox', label: '多选' },
  { value: 'select', label: '下拉选择' },
];

const hasOptions = computed(() =>
  ['radio', 'checkbox', 'select'].includes(props.field.type),
);

const ruleFields = computed<RuleFieldOption[]>(() => {
  const result: RuleFieldOption[] = [];
  for (const section of props.sections) {
    for (const item of section.fields) {
      if (item === props.field) {
        continue;
      }
      result.push({
        path: `${section.key}.${item.key}`,
        label: `${section.title} · ${item.label}`,
        field: item,
      });
    }
  }
  return result;
});

if (!props.field.validators) {
  props.field.validators = {};
}

const validators = computed(() => props.field.validators!);

watch(
  () => props.field.type,
  (type) => {
    if (['radio', 'checkbox', 'select'].includes(type) && !props.field.options?.length) {
      props.field.options = [
        { label: '选项1', value: 'option_1' },
        { label: '选项2', value: 'option_2' },
      ];
    }
  },
);

function addOption(): void {
  const list = props.field.options ?? [];
  list.push({
    label: `选项${list.length + 1}`,
    value: `option_${Date.now().toString(36)}`,
  });
  props.field.options = list;
}

function removeOption(index: number): void {
  props.field.options?.splice(index, 1);
}
</script>

<template>
  <div class="field-editor">
    <div class="editor-section">
      <h4>字段设置</h4>
      <el-form label-position="top" size="small">
        <el-form-item label="字段名称">
          <el-input v-model="field.label" maxlength="50" />
        </el-form-item>
        <el-form-item label="字段类型">
          <el-select v-model="field.type" class="full">
            <el-option
              v-for="item in fieldTypes"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="是否必填">
          <el-switch v-model="field.required" />
        </el-form-item>
        <el-form-item label="提示文字">
          <el-input v-model="field.placeholder" placeholder="输入框占位提示" />
        </el-form-item>
        <el-form-item v-if="field.type === 'number'" label="单位">
          <el-input v-model="field.unit" placeholder="例如：cm、g/L" />
        </el-form-item>
        <div class="key-hint">
          字段标识：<code>{{ field.key }}</code>（发布后请勿修改）
        </div>
      </el-form>
    </div>

    <div v-if="hasOptions" class="editor-section">
      <h4>选项设置</h4>
      <div
        v-for="(option, index) in field.options ?? []"
        :key="index"
        class="option-row"
      >
        <el-input v-model="option.label" size="small" placeholder="选项名称" />
        <el-input v-model="option.value" size="small" placeholder="选项值" />
        <el-button text type="danger" size="small" @click="removeOption(index)">
          删除
        </el-button>
      </div>
      <el-button size="small" plain class="full" @click="addOption">
        添加选项
      </el-button>
    </div>

    <div v-if="field.type === 'number'" class="editor-section">
      <h4>数值范围</h4>
      <div class="range-row">
        <el-input-number
          v-model="validators.min"
          size="small"
          controls-position="right"
          placeholder="最小值"
        />
        <span>至</span>
        <el-input-number
          v-model="validators.max"
          size="small"
          controls-position="right"
          placeholder="最大值"
        />
      </div>
    </div>

    <div class="editor-section">
      <h4>显示与必填规则</h4>
      <RuleBuilder
        :model-value="field.visibleWhen"
        :fields="ruleFields"
        title="满足条件时显示"
        @update:model-value="field.visibleWhen = $event"
      />
      <RuleBuilder
        class="rule-gap"
        :model-value="field.requiredWhen"
        :fields="ruleFields"
        title="满足条件时必填"
        @update:model-value="field.requiredWhen = $event"
      />
    </div>

    <el-button type="danger" plain class="full" @click="emit('remove')">
      删除该字段
    </el-button>
  </div>
</template>

<style scoped>
.field-editor {
  display: grid;
  gap: 18px;
}

.editor-section h4 {
  margin: 0 0 12px;
  color: var(--text);
  font-size: 13px;
}

.full {
  width: 100%;
}

.key-hint {
  color: var(--text-muted);
  font-size: 11px;
  line-height: 1.6;
}

.key-hint code {
  padding: 1px 4px;
  border-radius: 4px;
  color: var(--text-secondary);
  background: #f0f3f7;
}

.option-row {
  display: grid;
  grid-template-columns: 1fr 1fr auto;
  gap: 6px;
  margin-bottom: 6px;
}

.range-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.range-row span {
  color: var(--text-muted);
  font-size: 12px;
}

.rule-gap {
  margin-top: 10px;
}
</style>
