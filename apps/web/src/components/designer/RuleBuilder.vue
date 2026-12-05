<script setup lang="ts">
import { computed, reactive, watch } from 'vue';
import type { FieldSchema, RuleExpression } from '@crf/shared';

export interface RuleFieldOption {
  path: string;
  label: string;
  field: FieldSchema;
}

const props = defineProps<{
  modelValue: RuleExpression;
  fields: RuleFieldOption[];
  title: string;
}>();

const emit = defineEmits<{ 'update:modelValue': [RuleExpression] }>();

const operators = [
  { value: '==', label: '等于' },
  { value: '!=', label: '不等于' },
  { value: '>', label: '大于' },
  { value: '>=', label: '大于等于' },
  { value: '<', label: '小于' },
  { value: '<=', label: '小于等于' },
];

const supported = new Set(operators.map((item) => item.value));

const state = reactive<{
  enabled: boolean;
  path: string;
  operator: string;
  value: any;
}>({
  enabled: false,
  path: '',
  operator: '==',
  value: '',
});

function parseRule(rule: RuleExpression): {
  path: string;
  operator: string;
  value: unknown;
} | null {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) {
    return null;
  }
  const keys = Object.keys(rule as Record<string, unknown>);
  if (keys.length !== 1 || !supported.has(keys[0])) {
    return null;
  }
  const args = (rule as Record<string, unknown>)[keys[0]];
  if (!Array.isArray(args) || args.length !== 2) {
    return null;
  }
  const left = args[0] as { var?: string } | undefined;
  if (!left || typeof left !== 'object' || typeof left.var !== 'string') {
    return null;
  }
  return { path: left.var, operator: keys[0], value: args[1] };
}

const initial = parseRule(props.modelValue);
if (initial) {
  state.enabled = true;
  state.path = initial.path;
  state.operator = initial.operator;
  state.value = initial.value;
}

const sourceField = computed(
  () => props.fields.find((item) => item.path === state.path)?.field,
);

watch(
  () => state.path,
  () => {
    const field = sourceField.value;
    if (field?.options?.length) {
      state.value = field.options[0].value;
    } else if (state.value === '' || state.value === undefined) {
      state.value = '';
    }
  },
);

function buildRule(): RuleExpression | undefined {
  if (!state.enabled || !state.path) {
    return undefined;
  }
  return {
    [state.operator]: [{ var: state.path }, state.value],
  };
}

watch(
  state,
  () => {
    const rule = buildRule();
    if (JSON.stringify(rule ?? null) === JSON.stringify(props.modelValue ?? null)) {
      return;
    }
    emit('update:modelValue', rule);
  },
  { deep: true },
);
</script>

<template>
  <div class="rule-builder">
    <div class="rule-head">
      <span>{{ title }}</span>
      <el-switch v-model="state.enabled" size="small" />
    </div>

    <div v-if="state.enabled" class="rule-body">
      <el-select
        v-model="state.path"
        placeholder="选择判断字段"
        filterable
        size="small"
        class="full"
      >
        <el-option
          v-for="item in fields"
          :key="item.path"
          :label="item.label"
          :value="item.path"
        />
      </el-select>

      <div class="rule-row">
        <el-select v-model="state.operator" size="small" class="operator">
          <el-option
            v-for="item in operators"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>

        <el-select
          v-if="sourceField?.options?.length"
          v-model="state.value"
          size="small"
          class="value"
        >
          <el-option
            v-for="option in sourceField.options"
            :key="String(option.value)"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
        <el-input-number
          v-else-if="sourceField?.type === 'number'"
          v-model="state.value"
          size="small"
          controls-position="right"
          class="value"
        />
        <el-input
          v-else
          v-model="state.value"
          size="small"
          placeholder="比较值"
          class="value"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.rule-builder {
  padding: 12px;
  border: 1px solid #eef3fa;
  border-radius: 12px;
  background: #fbfdff;
}

.rule-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #51637a;
  font-size: 13px;
}

.rule-body {
  display: grid;
  gap: 8px;
  margin-top: 10px;
}

.rule-row {
  display: flex;
  gap: 8px;
}

.full {
  width: 100%;
}

.operator {
  width: 108px;
  flex-shrink: 0;
}

.value {
  flex: 1;
  min-width: 0;
}
</style>
