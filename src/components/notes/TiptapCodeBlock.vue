<script setup lang="ts">
import { NodeViewContent, NodeViewWrapper, nodeViewProps } from '@tiptap/vue-3'
import { ElMessage } from 'element-plus'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  COMMON_CODE_LANGUAGES,
  copyCodeText,
  countCodeLines,
  formatCodeLanguageLabel
} from '@/utils/codeBlock'

/**
 * Tiptap 富文本代码块 NodeView 组件
 * - 顶部工具栏左侧：折叠/展开按钮 + 代码语言显示（编辑模式下支持切换代码语言）
 * - 顶部工具栏右侧：一键复制按钮 + 全屏查看/编辑按钮（支持 Esc 退出且不退出外层编辑器全屏）
 */
const props = defineProps(nodeViewProps)
const { t } = useI18n()

const isCollapsed = ref(false)
const isFullscreen = ref(false)
const isCopied = ref(false)
let copyResetTimer: ReturnType<typeof setTimeout> | null = null

const isEditable = computed(() => props.editor?.isEditable ?? true)

const currentLanguage = computed(() => {
  const lang = props.node?.attrs?.language
  return typeof lang === 'string' ? lang.trim() : ''
})

const displayLanguageLabel = computed(() =>
  formatCodeLanguageLabel(currentLanguage.value, t('notes.codeBlock.plainText'))
)

const languageClass = computed(() =>
  currentLanguage.value ? `language-${currentLanguage.value}` : undefined
)

const languageOptions = computed(() => {
  const plainOption = { value: '', label: t('notes.codeBlock.plainText') }
  const options = [plainOption, ...COMMON_CODE_LANGUAGES]
  const current = currentLanguage.value
  if (
    current &&
    !options.some((opt) => opt.value.toLowerCase() === current.toLowerCase())
  ) {
    options.push({
      value: current,
      label: formatCodeLanguageLabel(current, t('notes.codeBlock.plainText'))
    })
  }
  return options
})

const lineCount = computed(() => countCodeLines(props.node?.textContent || ''))

function toggleCollapse() {
  isCollapsed.value = !isCollapsed.value
  if (isCollapsed.value && isFullscreen.value) {
    isFullscreen.value = false
  }
}

function toggleFullscreen() {
  if (!isFullscreen.value && isCollapsed.value) {
    isCollapsed.value = false
  }
  isFullscreen.value = !isFullscreen.value
}

function handleLanguageChange(e: Event) {
  const value = (e.target as HTMLSelectElement).value
  props.updateAttributes({ language: value || null })
}

async function handleCopy() {
  const codeText = props.node?.textContent || ''
  const ok = await copyCodeText(codeText)
  if (!ok) {
    ElMessage.error(t('notes.codeBlock.copyFailed'))
    return
  }
  isCopied.value = true
  if (copyResetTimer) {
    clearTimeout(copyResetTimer)
  }
  copyResetTimer = setTimeout(() => {
    isCopied.value = false
    copyResetTimer = null
  }, 2000)
}

function handleWindowKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isFullscreen.value) {
    e.preventDefault()
    e.stopPropagation()
    e.stopImmediatePropagation()
    isFullscreen.value = false
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleWindowKeydown, true)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleWindowKeydown, true)
  if (copyResetTimer) {
    clearTimeout(copyResetTimer)
    copyResetTimer = null
  }
})
</script>

<template>
  <node-view-wrapper
    class="candy-code-block candy-tiptap-code-block"
    :class="{
      'is-collapsed': isCollapsed,
      'is-fullscreen': isFullscreen
    }"
    data-testid="code-block-wrapper"
  >
    <!-- 代码块顶部工具栏 -->
    <div
      class="candy-code-block-toolbar"
      contenteditable="false"
      data-testid="code-block-toolbar"
    >
      <!-- 工具栏左侧：折叠按钮 + 显示代码类型 -->
      <div class="candy-code-block-toolbar-left">
        <button
          type="button"
          data-testid="code-block-collapse-btn"
          class="candy-code-block-btn candy-code-block-collapse-btn"
          :aria-expanded="!isCollapsed"
          :aria-label="isCollapsed ? t('notes.codeBlock.expand') : t('notes.codeBlock.collapse')"
          :title="isCollapsed ? t('notes.codeBlock.expand') : t('notes.codeBlock.collapse')"
          @click.stop="toggleCollapse"
        >
          <svg
            class="candy-code-block-collapse-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 9l6 6 6-6" />
          </svg>
        </button>

        <div class="candy-code-block-lang-wrap">
          <span data-testid="code-block-language" class="candy-code-block-lang">
            <span>{{ displayLanguageLabel }}</span>
            <svg
              v-if="isEditable"
              class="h-3 w-3 opacity-60"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              aria-hidden="true"
            >
              <path stroke-linecap="round" stroke-linejoin="round" d="M8 9l4-4 4 4m0 6l-4 4-4-4" />
            </svg>
          </span>
          <select
            v-if="isEditable"
            data-testid="code-block-language-select"
            class="candy-code-block-lang-select"
            :value="currentLanguage"
            :aria-label="t('notes.codeBlock.languageLabel')"
            :title="t('notes.codeBlock.languageLabel')"
            @change="handleLanguageChange"
          >
            <option
              v-for="opt in languageOptions"
              :key="opt.value || '__plain__'"
              :value="opt.value"
            >
              {{ opt.label }}
            </option>
          </select>
        </div>

        <span
          v-if="isCollapsed"
          data-testid="code-block-collapsed-hint"
          class="candy-code-block-collapsed-hint"
        >
          {{ t('notes.codeBlock.collapsedLines', { count: lineCount }) }}
        </span>
      </div>

      <!-- 工具栏右侧：一键复制按钮 + 全屏按钮 -->
      <div class="candy-code-block-toolbar-right">
        <button
          type="button"
          data-testid="code-block-copy-btn"
          class="candy-code-block-btn candy-code-block-copy-btn"
          :class="{ 'is-copied': isCopied }"
          :title="isCopied ? t('notes.codeBlock.copied') : t('notes.codeBlock.copy')"
          :aria-label="isCopied ? t('notes.codeBlock.copied') : t('notes.codeBlock.copy')"
          @click.stop="handleCopy"
        >
          <svg
            v-if="isCopied"
            class="h-3.5 w-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
          </svg>
          <svg
            v-else
            class="h-3.5 w-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          <span>{{ isCopied ? t('notes.codeBlock.copied') : t('notes.codeBlock.copy') }}</span>
        </button>

        <button
          type="button"
          data-testid="code-block-fullscreen-btn"
          class="candy-code-block-btn candy-code-block-fullscreen-btn"
          :class="{ 'is-active': isFullscreen }"
          :title="isFullscreen ? t('notes.codeBlock.exitFullscreen') : t('notes.codeBlock.fullscreen')"
          :aria-label="isFullscreen ? t('notes.codeBlock.exitFullscreen') : t('notes.codeBlock.fullscreen')"
          @click.stop="toggleFullscreen"
        >
          <svg
            v-if="isFullscreen"
            class="h-3.5 w-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"
            />
          </svg>
          <svg
            v-else
            class="h-3.5 w-3.5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"
            />
          </svg>
          <span>{{ isFullscreen ? t('notes.codeBlock.exitFullscreen') : t('notes.codeBlock.fullscreen') }}</span>
        </button>
      </div>
    </div>

    <pre v-show="!isCollapsed"><node-view-content as="code" :class="languageClass" /></pre>
  </node-view-wrapper>
</template>
