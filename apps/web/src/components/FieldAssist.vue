<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { ElMessage } from 'element-plus';

interface SpeechRecognitionResultLike {
  0?: { transcript?: string };
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<SpeechRecognitionResultLike> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const props = withDefaults(
  defineProps<{
    modelValue?: unknown;
    disabled?: boolean;
    label?: string;
  }>(),
  { disabled: false, label: '当前字段' },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
}>();

const listening = ref(false);
const ocrVisible = ref(false);
const ocrLoading = ref(false);
const ocrProgress = ref(0);
const ocrText = ref('');
const fileInput = ref<HTMLInputElement>();
let recognition: SpeechRecognitionLike | null = null;

function appendText(text: string): void {
  const content = text.trim();
  if (!content) {
    return;
  }
  const current = String(props.modelValue ?? '').trimEnd();
  emit('update:modelValue', current ? `${current}\n${content}` : content);
}

function getSpeechCtor(): SpeechRecognitionCtor | null {
  const api = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return api.SpeechRecognition ?? api.webkitSpeechRecognition ?? null;
}

function startVoice(): void {
  if (listening.value) {
    recognition?.stop();
    return;
  }
  const Ctor = getSpeechCtor();
  if (!Ctor) {
    ElMessage.warning('当前浏览器不支持语音识别，请使用 Chrome 或 Edge');
    return;
  }
  recognition = new Ctor();
  recognition.lang = 'zh-CN';
  recognition.interimResults = false;
  recognition.continuous = false;
  recognition.onresult = (event) => {
    const text = Array.from(event.results)
      .map((item) => item[0]?.transcript ?? '')
      .join('')
      .trim();
    if (text) {
      appendText(text);
      ElMessage.success('语音已填入当前字段');
    }
  };
  recognition.onerror = (event) => {
    if (event.error === 'not-allowed') {
      ElMessage.warning('麦克风权限被拒绝，请在浏览器中允许访问');
    } else if (event.error !== 'aborted') {
      ElMessage.error('语音识别失败，请重试');
    }
  };
  recognition.onend = () => {
    listening.value = false;
  };
  try {
    recognition.start();
    listening.value = true;
  } catch {
    ElMessage.error('语音识别启动失败，请检查麦克风');
  }
}

function openOcr(): void {
  if (props.disabled) {
    return;
  }
  fileInput.value?.click();
}

async function onOcrFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) {
    return;
  }
  if (!file.type.startsWith('image/')) {
    ElMessage.warning('请选择图片文件');
    return;
  }
  ocrVisible.value = true;
  ocrLoading.value = true;
  ocrProgress.value = 0;
  ocrText.value = '';
  try {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('chi_sim+eng', 1, {
      logger: (message: { progress?: number }) => {
        if (typeof message.progress === 'number') {
          ocrProgress.value = Math.round(message.progress * 100);
        }
      },
    });
    try {
      const result = await worker.recognize(file);
      ocrText.value = result.data.text.trim();
      if (!ocrText.value) {
        ElMessage.warning('未识别到文字，请换一张清晰的图片');
      }
    } finally {
      await worker.terminate();
    }
  } catch {
    ElMessage.error('OCR 引擎加载失败，请检查网络后重试');
    ocrVisible.value = false;
  } finally {
    ocrLoading.value = false;
  }
}

function applyOcr(): void {
  if (!ocrText.value.trim()) {
    return;
  }
  appendText(ocrText.value);
  ocrVisible.value = false;
  ElMessage.success('识别结果已填入当前字段');
}

onBeforeUnmount(() => {
  recognition?.abort();
  recognition = null;
});
</script>

<template>
  <div v-if="!disabled" class="field-assist">
    <input
      ref="fileInput"
      type="file"
      accept="image/*"
      class="hidden-input"
      @change="onOcrFileChange"
    />
    <el-button
      size="small"
      class="assist-button"
      native-type="button"
      :title="`语音录入${label}`"
      @click="startVoice"
    >
      {{ listening ? '停止语音' : '语音录入' }}
    </el-button>
    <el-button
      size="small"
      class="assist-button"
      native-type="button"
      :title="`识别图片文字并填入${label}`"
      @click="openOcr"
    >
      图片识别
    </el-button>
  </div>

  <el-dialog
    v-model="ocrVisible"
    title="图片文字识别"
    width="640px"
    append-to-body
    :close-on-click-modal="!ocrLoading"
    :close-on-press-escape="!ocrLoading"
    :show-close="!ocrLoading"
  >
    <el-progress
      v-if="ocrLoading"
      :percentage="ocrProgress"
      :stroke-width="10"
      striped
      striped-flow
    />
    <p v-if="ocrLoading" class="ocr-tip">
      首次识别需要加载中文模型，请稍候。图片只在本地浏览器处理，不会上传服务器。
    </p>
    <el-input
      v-else
      v-model="ocrText"
      type="textarea"
      :rows="10"
      placeholder="识别结果会显示在这里，可修改后再填入字段"
    />
    <template #footer>
      <el-button :disabled="ocrLoading" @click="ocrVisible = false">取消</el-button>
      <el-button
        type="primary"
        :disabled="ocrLoading || !ocrText.trim()"
        @click="applyOcr"
      >
        填入当前字段
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.field-assist {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  color: var(--text-muted);
  font-size: 12px;
}

.field-assist::before {
  content: '辅助录入';
  margin-right: 2px;
}

.field-assist :deep(.el-button + .el-button) {
  margin-left: 0;
}

.assist-button {
  height: 24px;
  padding: 0 8px;
}

.hidden-input {
  display: none;
}

.ocr-tip {
  margin: 12px 0 0;
  color: var(--text-muted);
  font-size: 12px;
}
</style>
