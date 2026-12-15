import { ElMessage } from 'element-plus'
import { onBeforeUnmount, onMounted, ref, watch, type Ref, type WatchSource } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  copyCodeText,
  countCodeLines,
  extractCodeLanguageFromElement,
  formatCodeLanguageLabel
} from '@/utils/codeBlock'

const CHEVRON_SVG =
  '<svg class="candy-code-block-collapse-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M6 9l6 6 6-6" /></svg>'

const COPY_SVG =
  '<svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>'

const CHECK_SVG =
  '<svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" /></svg>'

const EXPAND_SVG =
  '<svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" /></svg>'

const SHRINK_SVG =
  '<svg class="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" /></svg>'

export interface UseCodeBlockToolbarOptions {
  /** 当该值变化时重置折叠与全屏状态（如切换笔记或分享码） */
  resetKey?: WatchSource<unknown>
}

/**
 * 为通过 v-html 渲染的 Markdown / HTML 正文容器内的 <pre> 代码块自动挂载顶部工具栏：
 * - 左侧：折叠/展开按钮 + 代码类型标签（及折叠行数提示）
 * - 右侧：一键复制按钮 + 全屏查看按钮（支持 Esc 退出且不误触外层编辑器全屏）
 */
export function useCodeBlockToolbar(
  containerRef: Ref<HTMLElement | null>,
  deps: WatchSource<unknown>[] = [],
  options: UseCodeBlockToolbarOptions = {}
) {
  const { t, locale } = useI18n()

  const collapsedIndices = ref<Set<number>>(new Set())
  const fullscreenIndex = ref<number | null>(null)
  const copyTimers = new Set<ReturnType<typeof setTimeout>>()

  function clearCopyTimers() {
    for (const timer of copyTimers) {
      clearTimeout(timer)
    }
    copyTimers.clear()
  }

  function setButtonIconAndLabel(btn: HTMLButtonElement, svgMarkup: string, label: string) {
    btn.innerHTML = svgMarkup
    const span = document.createElement('span')
    span.textContent = label
    btn.appendChild(span)
  }

  function syncBlockView(wrapper: HTMLElement, index: number, preEl: HTMLElement) {
    const isCollapsed = collapsedIndices.value.has(index)
    const isFullscreen = fullscreenIndex.value === index

    wrapper.classList.toggle('is-collapsed', isCollapsed)
    wrapper.classList.toggle('is-fullscreen', isFullscreen)

    const collapseBtn = wrapper.querySelector<HTMLButtonElement>('[data-testid="code-block-collapse-btn"]')
    if (collapseBtn) {
      const label = isCollapsed ? t('notes.codeBlock.expand') : t('notes.codeBlock.collapse')
      collapseBtn.setAttribute('aria-expanded', String(!isCollapsed))
      collapseBtn.setAttribute('aria-label', label)
      collapseBtn.title = label
    }

    const langEl = wrapper.querySelector<HTMLElement>('[data-testid="code-block-language"]')
    if (langEl) {
      const rawLang = wrapper.dataset.codeLang || ''
      langEl.textContent = formatCodeLanguageLabel(rawLang, t('notes.codeBlock.plainText'))
    }

    const collapsedHint = wrapper.querySelector<HTMLElement>('[data-testid="code-block-collapsed-hint"]')
    if (collapsedHint) {
      if (isCollapsed) {
        const lineCount = countCodeLines(preEl.querySelector('code')?.textContent ?? preEl.textContent ?? '')
        collapsedHint.textContent = t('notes.codeBlock.collapsedLines', { count: lineCount })
        collapsedHint.style.display = ''
      } else {
        collapsedHint.style.display = 'none'
      }
    }

    const copyBtn = wrapper.querySelector<HTMLButtonElement>('[data-testid="code-block-copy-btn"]')
    if (copyBtn && !copyBtn.classList.contains('is-copied')) {
      const copyLabel = t('notes.codeBlock.copy')
      copyBtn.title = copyLabel
      copyBtn.setAttribute('aria-label', copyLabel)
      setButtonIconAndLabel(copyBtn, COPY_SVG, copyLabel)
    }

    const fullscreenBtn = wrapper.querySelector<HTMLButtonElement>(
      '[data-testid="code-block-fullscreen-btn"]'
    )
    if (fullscreenBtn) {
      const fsLabel = isFullscreen
        ? t('notes.codeBlock.exitFullscreen')
        : t('notes.codeBlock.fullscreen')
      fullscreenBtn.classList.toggle('is-active', isFullscreen)
      fullscreenBtn.title = fsLabel
      fullscreenBtn.setAttribute('aria-label', fsLabel)
      setButtonIconAndLabel(fullscreenBtn, isFullscreen ? SHRINK_SVG : EXPAND_SVG, fsLabel)
    }
  }

  function enhanceCodeBlocks() {
    const container = containerRef.value
    if (!container) return

    const preElements = Array.from(container.querySelectorAll<HTMLElement>('pre'))
    if (fullscreenIndex.value !== null && fullscreenIndex.value >= preElements.length) {
      fullscreenIndex.value = null
    }

    preElements.forEach((preEl, index) => {
      const existingWrapper = preEl.parentElement?.classList.contains('candy-code-block')
        ? preEl.parentElement
        : null

      if (existingWrapper) {
        existingWrapper.dataset.codeIndex = String(index)
        syncBlockView(existingWrapper, index, preEl)
        return
      }

      const rawLang = extractCodeLanguageFromElement(preEl)

      const wrapper = document.createElement('div')
      wrapper.className = 'candy-code-block'
      wrapper.setAttribute('data-testid', 'code-block-wrapper')
      wrapper.dataset.codeLang = rawLang
      wrapper.dataset.codeIndex = String(index)

      const toolbar = document.createElement('div')
      toolbar.className = 'candy-code-block-toolbar'
      toolbar.setAttribute('data-testid', 'code-block-toolbar')

      // 工具栏左侧：折叠按钮 + 代码类型标签 + 折叠行数提示
      const leftGroup = document.createElement('div')
      leftGroup.className = 'candy-code-block-toolbar-left'

      const collapseBtn = document.createElement('button')
      collapseBtn.type = 'button'
      collapseBtn.className = 'candy-code-block-btn candy-code-block-collapse-btn'
      collapseBtn.setAttribute('data-testid', 'code-block-collapse-btn')
      collapseBtn.innerHTML = CHEVRON_SVG
      collapseBtn.addEventListener('click', () => {
        const idx = Number(wrapper.dataset.codeIndex ?? index)
        const next = new Set(collapsedIndices.value)
        if (next.has(idx)) {
          next.delete(idx)
        } else {
          next.add(idx)
          if (fullscreenIndex.value === idx) {
            fullscreenIndex.value = null
          }
        }
        collapsedIndices.value = next
        syncBlockView(wrapper, idx, preEl)
      })

      const langBadge = document.createElement('span')
      langBadge.className = 'candy-code-block-lang'
      langBadge.setAttribute('data-testid', 'code-block-language')

      const collapsedHint = document.createElement('span')
      collapsedHint.className = 'candy-code-block-collapsed-hint'
      collapsedHint.setAttribute('data-testid', 'code-block-collapsed-hint')

      leftGroup.appendChild(collapseBtn)
      leftGroup.appendChild(langBadge)
      leftGroup.appendChild(collapsedHint)

      // 工具栏右侧：一键复制按钮 + 全屏按钮
      const rightGroup = document.createElement('div')
      rightGroup.className = 'candy-code-block-toolbar-right'

      const copyBtn = document.createElement('button')
      copyBtn.type = 'button'
      copyBtn.className = 'candy-code-block-btn candy-code-block-copy-btn'
      copyBtn.setAttribute('data-testid', 'code-block-copy-btn')
      copyBtn.addEventListener('click', async () => {
        const codeText = preEl.querySelector('code')?.textContent ?? preEl.textContent ?? ''
        const ok = await copyCodeText(codeText)
        if (!ok) {
          ElMessage.error(t('notes.codeBlock.copyFailed'))
          return
        }
        copyBtn.classList.add('is-copied')
        const copiedLabel = t('notes.codeBlock.copied')
        copyBtn.title = copiedLabel
        copyBtn.setAttribute('aria-label', copiedLabel)
        setButtonIconAndLabel(copyBtn, CHECK_SVG, copiedLabel)

        const timer = setTimeout(() => {
          copyTimers.delete(timer)
          copyBtn.classList.remove('is-copied')
          const copyLabel = t('notes.codeBlock.copy')
          copyBtn.title = copyLabel
          copyBtn.setAttribute('aria-label', copyLabel)
          setButtonIconAndLabel(copyBtn, COPY_SVG, copyLabel)
        }, 2000)
        copyTimers.add(timer)
      })

      const fullscreenBtn = document.createElement('button')
      fullscreenBtn.type = 'button'
      fullscreenBtn.className = 'candy-code-block-btn candy-code-block-fullscreen-btn'
      fullscreenBtn.setAttribute('data-testid', 'code-block-fullscreen-btn')
      fullscreenBtn.addEventListener('click', () => {
        const idx = Number(wrapper.dataset.codeIndex ?? index)
        if (fullscreenIndex.value === idx) {
          fullscreenIndex.value = null
        } else {
          // 若当前处于折叠状态，进入全屏时自动展开以便查看代码
          if (collapsedIndices.value.has(idx)) {
            const next = new Set(collapsedIndices.value)
            next.delete(idx)
            collapsedIndices.value = next
          }
          fullscreenIndex.value = idx
        }
        const allWrappers = container.querySelectorAll<HTMLElement>('.candy-code-block')
        allWrappers.forEach((w, wIdx) => {
          const pre = w.querySelector<HTMLElement>('pre')
          if (pre) syncBlockView(w, wIdx, pre)
        })
      })

      rightGroup.appendChild(copyBtn)
      rightGroup.appendChild(fullscreenBtn)

      toolbar.appendChild(leftGroup)
      toolbar.appendChild(rightGroup)

      preEl.parentNode?.insertBefore(wrapper, preEl)
      wrapper.appendChild(toolbar)
      wrapper.appendChild(preEl)

      syncBlockView(wrapper, index, preEl)
    })
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && fullscreenIndex.value !== null) {
      e.preventDefault()
      e.stopPropagation()
      e.stopImmediatePropagation()
      fullscreenIndex.value = null
      const container = containerRef.value
      if (container) {
        const wrappers = container.querySelectorAll<HTMLElement>('.candy-code-block')
        wrappers.forEach((w, idx) => {
          const pre = w.querySelector<HTMLElement>('pre')
          if (pre) syncBlockView(w, idx, pre)
        })
      }
    }
  }

  if (options.resetKey) {
    watch(options.resetKey, () => {
      collapsedIndices.value = new Set()
      fullscreenIndex.value = null
    })
  }

  watch(
    [containerRef, locale, ...deps],
    () => {
      enhanceCodeBlocks()
    },
    { flush: 'post', immediate: true }
  )

  onMounted(() => {
    window.addEventListener('keydown', handleWindowKeydown, true)
    enhanceCodeBlocks()
  })

  onBeforeUnmount(() => {
    window.removeEventListener('keydown', handleWindowKeydown, true)
    clearCopyTimers()
  })

  return {
    collapsedIndices,
    fullscreenIndex,
    enhanceCodeBlocks
  }
}
