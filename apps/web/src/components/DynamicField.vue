<script setup lang="ts">
import { computed } from 'vue';
import { isFieldVisible, type FieldSchema } from '@crf/shared';
import FieldAssist from './FieldAssist.vue';

const props = withDefaults(
  defineProps<{
    field: FieldSchema;
    data: Record<string, unknown>;
    disabled?: boolean;
  }>(),
  { disabled: false },
);

const visible = computed(() => isFieldVisible(props.field, props.data));

const value = computed<any>({
  get: () => props.data[props.field.key],
  set: (next) => {
    props.data[props.field.key] = next;
  },
});
</script>

<template>
  <el-form-item
    v-if="visible"
    :label="field.label"
    :required="field.required"
    class="dynamic-field"
    :class="{ 'is-wide': field.type === 'textarea' }"
  >
    <div
      v-if="field.type === 'text' || field.type === 'textarea'"
      class="text-field"
    >
      <el-input
        v-if="field.type === 'text'"
        v-model="value"
        :placeholder="field.placeholder || `请输入${field.label}`"
        :disabled="disabled"
        clearable
      />
      <el-input
        v-else
        v-model="value"
        type="textarea"
        :rows="3"
        :placeholder="field.placeholder || `请输入${field.label}`"
        :disabled="disabled"
      />
      <FieldAssist
        v-model="value"
        :disabled="disabled"
        :label="field.label"
      />
    </div>

    <div v-else-if="field.type === 'number'" class="with-unit">
      <el-input-number
        v-model="value"
        :min="field.validators?.min"
        :max="field.validators?.max"
        :disabled="disabled"
        controls-position="right"
        class="full-width"
      />
      <span v-if="field.unit" class="unit">{{ field.unit }}</span>
    </div>

    <div v-else-if="field.type === 'date' || field.type === 'datetime'" class="with-unit">
      <el-date-picker
        v-model="value"
        :type="field.type === 'date' ? 'date' : 'datetime'"
        :value-format="field.type === 'date' ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH:mm:ss'"
        :placeholder="`请选择${field.label}`"
        :disabled="disabled"
        class="full-width"
      />
    </div>

    <el-radio-group
      v-else-if="field.type === 'radio'"
      v-model="value"
      :disabled="disabled"
    >
      <el-radio
        v-for="option in field.options ?? []"
        :key="String(option.value)"
        :value="option.value"
      >
        {{ option.label }}
      </el-radio>
    </el-radio-group>

    <el-checkbox-group
      v-else-if="field.type === 'checkbox'"
      v-model="value"
      :disabled="disabled"
    >
      <el-checkbox
        v-for="option in field.options ?? []"
        :key="String(option.value)"
        :value="option.value"
      >
        {{ option.label }}
      </el-checkbox>
    </el-checkbox-group>

    <el-select
      v-else-if="field.type === 'select'"
      v-model="value"
      :placeholder="`请选择${field.label}`"
      :disabled="disabled"
      clearable
      class="full-width"
    >
      <el-option
        v-for="option in field.options ?? []"
        :key="String(option.value)"
        :label="option.label"
        :value="option.value"
      />
    </el-select>

    <span v-else class="unsupported">暂不支持的字段类型</span>

    <p v-if="field.help" class="field-help">{{ field.help }}</p>
  </el-form-item>
</template>

<style scoped>
.dynamic-field {
  margin-bottom: 18px;
}

.dynamic-field.is-wide {
  grid-column: 1 / -1;
}

.text-field {
  width: 100%;
}

.full-width {
  width: 100%;
}

.with-unit {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.unit {
  flex-shrink: 0;
  color: var(--text-secondary);
  font-size: 12px;
}

.field-help {
  width: 100%;
  margin: 4px 0 0;
  color: var(--text-muted);
  font-size: 12px;
}

.unsupported {
  color: var(--text-muted);
  font-size: 13px;
}
</style>
