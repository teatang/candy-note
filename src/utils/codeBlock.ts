/**
 * 代码块辅助工具：语言提取与展示映射、行数统计及剪贴板复制
 */

const CODE_LANGUAGE_DISPLAY_MAP: Record<string, string> = {
  js: 'JavaScript',
  javascript: 'JavaScript',
  mjs: 'JavaScript',
  cjs: 'JavaScript',
  ts: 'TypeScript',
  typescript: 'TypeScript',
  mts: 'TypeScript',
  cts: 'TypeScript',
  jsx: 'JSX',
  tsx: 'TSX',
  py: 'Python',
  python: 'Python',
  sh: 'Shell',
  shell: 'Shell',
  bash: 'Bash',
  zsh: 'Zsh',
  json: 'JSON',
  jsonc: 'JSONC',
  html: 'HTML',
  htm: 'HTML',
  css: 'CSS',
  scss: 'SCSS',
  sass: 'Sass',
  less: 'Less',
  sql: 'SQL',
  yml: 'YAML',
  yaml: 'YAML',
  md: 'Markdown',
  markdown: 'Markdown',
  vue: 'Vue',
  go: 'Go',
  golang: 'Go',
  rs: 'Rust',
  rust: 'Rust',
  java: 'Java',
  c: 'C',
  h: 'C',
  cpp: 'C++',
  'c++': 'C++',
  cc: 'C++',
  cs: 'C#',
  csharp: 'C#',
  php: 'PHP',
  rb: 'Ruby',
  ruby: 'Ruby',
  swift: 'Swift',
  kt: 'Kotlin',
  kotlin: 'Kotlin',
  xml: 'XML',
  svg: 'SVG',
  dockerfile: 'Dockerfile',
  docker: 'Dockerfile',
  nginx: 'Nginx',
  toml: 'TOML',
  ini: 'INI',
  diff: 'Diff',
  graphql: 'GraphQL',
  gql: 'GraphQL',
  regex: 'RegExp',
  http: 'HTTP'
}

export interface CodeLanguageOption {
  value: string
  label: string
}

export const COMMON_CODE_LANGUAGES: CodeLanguageOption[] = [
  { value: 'typescript', label: 'TypeScript' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'python', label: 'Python' },
  { value: 'html', label: 'HTML' },
  { value: 'css', label: 'CSS' },
  { value: 'json', label: 'JSON' },
  { value: 'bash', label: 'Bash' },
  { value: 'sql', label: 'SQL' },
  { value: 'markdown', label: 'Markdown' },
  { value: 'vue', label: 'Vue' },
  { value: 'go', label: 'Go' },
  { value: 'rust', label: 'Rust' },
  { value: 'java', label: 'Java' },
  { value: 'c', label: 'C' },
  { value: 'cpp', label: 'C++' },
  { value: 'yaml', label: 'YAML' },
  { value: 'xml', label: 'XML' }
]

const PLAIN_LANGUAGE_ALIASES = new Set(['', 'text', 'txt', 'plaintext', 'plain', 'none'])

/**
 * 从 <pre> 或内部 <code> 元素的类名/属性中提取代码语言标识
 */
export function extractCodeLanguageFromElement(preEl: HTMLElement): string {
  const codeEl = preEl.querySelector('code')
  const candidates = [codeEl, preEl].filter((el): el is HTMLElement => Boolean(el))

  for (const el of candidates) {
    const dataLang = el.getAttribute('data-language')?.trim()
    if (dataLang) return dataLang.toLowerCase()

    for (const cls of Array.from(el.classList)) {
      if (cls.startsWith('language-')) {
        return cls.slice('language-'.length).trim().toLowerCase()
      }
      if (cls.startsWith('lang-')) {
        return cls.slice('lang-'.length).trim().toLowerCase()
      }
    }
  }

  return ''
}

/**
 * 将代码语言标识格式化为易读的展示名称
 */
export function formatCodeLanguageLabel(
  lang: string | null | undefined,
  plainFallback: string
): string {
  const raw = (lang || '').trim()
  const normalized = raw.toLowerCase()
  if (PLAIN_LANGUAGE_ALIASES.has(normalized)) {
    return plainFallback
  }
  return CODE_LANGUAGE_DISPLAY_MAP[normalized] ?? raw
}

/**
 * 统计代码文本行数
 */
export function countCodeLines(text: string): number {
  if (!text) return 0
  const trimmedTrailingNewline = text.endsWith('\n') ? text.slice(0, -1) : text
  if (!trimmedTrailingNewline) return 1
  return trimmedTrailingNewline.split('\n').length
}

/**
 * 复制文本至剪贴板（优先使用 Clipboard API，不支持时降级为 textarea + execCommand）
 */
export async function copyCodeText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // 某些上下文下 Clipboard API 可能被拒绝，继续尝试降级方案
  }

  if (typeof document === 'undefined') return false

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-9999px'
    textarea.style.left = '-9999px'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}
