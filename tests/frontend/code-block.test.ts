import { flushPromises, mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { filesApi } from '@/api/files'
import { foldersApi } from '@/api/folders'
import { notesApi, publicShareApi } from '@/api/notes'
import NoteEditor from '@/components/notes/NoteEditor.vue'
import TiptapEditor from '@/components/notes/TiptapEditor.vue'
import { i18n } from '@/i18n'
import { useLocaleStore } from '@/stores/locale'
import { useNoteStore } from '@/stores/note'
import {
  copyCodeText,
  countCodeLines,
  extractCodeLanguageFromElement,
  formatCodeLanguageLabel
} from '@/utils/codeBlock'
import ShareView from '@/views/ShareView.vue'

describe('Code Block Toolbar Utilities & Components', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    i18n.global.locale.value = 'zh-CN'
    vi.restoreAllMocks()
  })

  it('codeBlock 工具函数应正确提取语言、格式化展示名称、统计行数与复制文本', async () => {
    const preTs = document.createElement('pre')
    const codeTs = document.createElement('code')
    codeTs.className = 'language-ts'
    preTs.appendChild(codeTs)

    expect(extractCodeLanguageFromElement(preTs)).toBe('ts')
    expect(formatCodeLanguageLabel('ts', '纯文本')).toBe('TypeScript')
    expect(formatCodeLanguageLabel('python', '纯文本')).toBe('Python')
    expect(formatCodeLanguageLabel('nginx', '纯文本')).toBe('Nginx')
    expect(formatCodeLanguageLabel('customlang', '纯文本')).toBe('customlang')
    expect(formatCodeLanguageLabel('', '纯文本')).toBe('纯文本')
    expect(formatCodeLanguageLabel('plaintext', 'Plain Text')).toBe('Plain Text')

    expect(countCodeLines('')).toBe(0)
    expect(countCodeLines('const a = 1\n')).toBe(1)
    expect(countCodeLines('line1\nline2\nline3')).toBe(3)

    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })

    const ok = await copyCodeText('console.log("candy")')
    expect(ok).toBe(true)
    expect(writeText).toHaveBeenCalledWith('console.log("candy")')
  })

  it('Markdown 笔记预览区的代码块应包含顶部工具栏，支持显示代码类型、折叠/展开、一键复制与全屏且 Esc 不误退编辑器全屏', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })

    vi.spyOn(foldersApi, 'list').mockResolvedValue({ folders: [] })
    vi.spyOn(notesApi, 'list').mockResolvedValue({
      notes: [
        {
          id: 'note-md-cb-1',
          userId: 'u-1',
          folderId: null,
          title: 'Markdown 代码块测试',
          content: [
            '# 示例',
            '',
            '```ts',
            'const greeting = "hello"',
            'console.log(greeting)',
            '```',
            '',
            '```',
            'plain block line',
            '```'
          ].join('\n'),
          format: 'markdown',
          isPinned: false,
          pinnedAt: null,
          sortOrder: 0,
          createdAt: 1,
          updatedAt: 1
        }
      ]
    })
    vi.spyOn(filesApi, 'listByNote').mockResolvedValue({ attachments: [] })
    vi.spyOn(notesApi, 'getShare').mockResolvedValue({ share: null })

    const pinia = createPinia()
    setActivePinia(pinia)
    const noteStore = useNoteStore()
    const localeStore = useLocaleStore()
    await noteStore.loadWorkspace()

    const wrapper = mount(NoteEditor, {
      attachTo: document.body,
      global: { plugins: [pinia, i18n, ElementPlus] }
    })
    await flushPromises()

    const codeWrappers = wrapper.findAll('.candy-markdown-body [data-testid="code-block-wrapper"]')
    expect(codeWrappers).toHaveLength(2)

    const firstBlock = codeWrappers[0]
    const secondBlock = codeWrappers[1]

    // 1. 工具栏左侧显示代码类型与折叠按钮
    expect(firstBlock.find('[data-testid="code-block-toolbar"]').exists()).toBe(true)
    expect(firstBlock.find('[data-testid="code-block-language"]').text()).toBe('TypeScript')
    expect(secondBlock.find('[data-testid="code-block-language"]').text()).toBe('纯文本')

    // 2. 折叠与展开功能
    const collapseBtn = firstBlock.find('[data-testid="code-block-collapse-btn"]')
    expect(collapseBtn.attributes('aria-expanded')).toBe('true')
    await collapseBtn.trigger('click')
    expect(firstBlock.classes()).toContain('is-collapsed')
    expect(collapseBtn.attributes('aria-expanded')).toBe('false')
    expect(firstBlock.find('[data-testid="code-block-collapsed-hint"]').text()).toContain('2 行')

    await collapseBtn.trigger('click')
    expect(firstBlock.classes()).not.toContain('is-collapsed')
    expect(collapseBtn.attributes('aria-expanded')).toBe('true')

    // 3. 工具栏右侧一键复制按钮
    const copyBtn = firstBlock.find('[data-testid="code-block-copy-btn"]')
    expect(copyBtn.text()).toContain('复制')
    await copyBtn.trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('const greeting = "hello"\nconsole.log(greeting)\n')
    expect(copyBtn.text()).toContain('已复制')

    // 4. 工具栏右侧全屏按钮（先开启外层 Markdown 全屏，再开启代码块全屏，按 Esc 仅退出代码块全屏）
    await wrapper.find('[data-testid="markdown-toggle-fullscreen"]').trigger('click')
    const mdWrapper = wrapper.find('[data-testid="markdown-editor-wrapper"]')
    expect(mdWrapper.classes()).toContain('fixed')

    // 若代码块处于折叠状态，点击全屏应自动展开
    await collapseBtn.trigger('click')
    expect(firstBlock.classes()).toContain('is-collapsed')

    const fullscreenBtn = firstBlock.find('[data-testid="code-block-fullscreen-btn"]')
    await fullscreenBtn.trigger('click')
    expect(firstBlock.classes()).toContain('is-fullscreen')
    expect(firstBlock.classes()).not.toContain('is-collapsed')
    expect(fullscreenBtn.text()).toContain('退出全屏')

    // 按 Esc 键仅退出代码块全屏，外层 Markdown 全屏保持不变
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    await flushPromises()
    expect(firstBlock.classes()).not.toContain('is-fullscreen')
    expect(mdWrapper.classes()).toContain('fixed')

    // 5. 切换国际化语言后工具栏文案同步更新
    localeStore.setLocale('en-US')
    await flushPromises()
    expect(secondBlock.find('[data-testid="code-block-language"]').text()).toBe('Plain Text')
    expect(secondBlock.find('[data-testid="code-block-copy-btn"]').text()).toContain('Copy')
    expect(secondBlock.find('[data-testid="code-block-fullscreen-btn"]').text()).toContain(
      'Fullscreen'
    )

    wrapper.unmount()
  })

  it('Tiptap 富文本编辑器中的代码块应展示顶部工具栏，支持折叠、切换语言、复制与全屏', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })

    const wrapper = mount(TiptapEditor, {
      attachTo: document.body,
      props: {
        modelValue: '<pre><code class="language-python">print("candy")\nprint("note")</code></pre>'
      },
      global: { plugins: [createPinia(), i18n, ElementPlus] }
    })
    await flushPromises()

    const codeBlock = wrapper.find('[data-testid="code-block-wrapper"]')
    expect(codeBlock.exists()).toBe(true)
    expect(codeBlock.find('[data-testid="code-block-toolbar"]').exists()).toBe(true)
    expect(codeBlock.find('[data-testid="code-block-language"]').text()).toBe('Python')

    // 切换代码语言后 HTML 输出同步更新
    const langSelect = codeBlock.find('[data-testid="code-block-language-select"]')
    expect(langSelect.exists()).toBe(true)
    await langSelect.setValue('typescript')
    await flushPromises()
    expect(codeBlock.find('[data-testid="code-block-language"]').text()).toBe('TypeScript')
    const emitted = wrapper.emitted('update:modelValue')
    expect(emitted?.[emitted.length - 1]?.[0]).toContain('language-typescript')

    // 折叠与展开
    const collapseBtn = codeBlock.find('[data-testid="code-block-collapse-btn"]')
    await collapseBtn.trigger('click')
    expect(codeBlock.classes()).toContain('is-collapsed')
    expect(codeBlock.find('[data-testid="code-block-collapsed-hint"]').text()).toContain('2 行')
    await collapseBtn.trigger('click')
    expect(codeBlock.classes()).not.toContain('is-collapsed')

    // 一键复制
    const copyBtn = codeBlock.find('[data-testid="code-block-copy-btn"]')
    await copyBtn.trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('print("candy")\nprint("note")')
    expect(copyBtn.text()).toContain('已复制')

    // 代码块全屏与 Esc 退出（不退出外层 Tiptap 全屏）
    await wrapper.find('[data-testid="tiptap-toggle-fullscreen"]').trigger('click')
    expect(wrapper.find('[data-testid="candy-tiptap-editor"]').classes()).toContain('fixed')

    const fullscreenBtn = codeBlock.find('[data-testid="code-block-fullscreen-btn"]')
    await fullscreenBtn.trigger('click')
    expect(codeBlock.classes()).toContain('is-fullscreen')

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    await flushPromises()
    expect(codeBlock.classes()).not.toContain('is-fullscreen')
    expect(wrapper.find('[data-testid="candy-tiptap-editor"]').classes()).toContain('fixed')

    wrapper.unmount()
  })

  it('ShareView 公开分享页中的代码块也应挂载顶部工具栏并支持交互', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText }
    })

    vi.spyOn(publicShareApi, 'get').mockResolvedValue({
      requirePassword: false,
      note: {
        shareCode: 'cb-share',
        noteId: 'n-cb',
        title: '分享代码块',
        content: '```json\n{"candy": true}\n```',
        format: 'markdown',
        authorName: 'Alice',
        viewCount: 1,
        requirePassword: false,
        expiresAt: null,
        createdAt: 1000,
        updatedAt: 2000
      }
    })

    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: { template: '<div />' } },
        { path: '/login', component: { template: '<div />' } },
        { path: '/s/:shareCode', component: ShareView }
      ]
    })
    await router.push('/s/cb-share')
    await router.isReady()

    const wrapper = mount(ShareView, {
      global: { plugins: [createPinia(), router, i18n, ElementPlus] }
    })
    await flushPromises()

    const codeBlock = wrapper.find('[data-testid="shared-note-content"] [data-testid="code-block-wrapper"]')
    expect(codeBlock.exists()).toBe(true)
    expect(codeBlock.find('[data-testid="code-block-language"]').text()).toBe('JSON')

    await codeBlock.find('[data-testid="code-block-copy-btn"]').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('{"candy": true}\n')

    await codeBlock.find('[data-testid="code-block-collapse-btn"]').trigger('click')
    expect(codeBlock.classes()).toContain('is-collapsed')

    await codeBlock.find('[data-testid="code-block-fullscreen-btn"]').trigger('click')
    expect(codeBlock.classes()).toContain('is-fullscreen')
    expect(codeBlock.classes()).not.toContain('is-collapsed')

    wrapper.unmount()
  })
})
