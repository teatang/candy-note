<script setup lang="ts">
import { onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { onUnauthorized } from '@/api/client'
import { useAuthStore } from '@/stores/auth'
import { useLocaleStore } from '@/stores/locale'
import { useNoteStore } from '@/stores/note'
import { useThemeStore } from '@/stores/theme'

/**
 * 根组件：注入 Element Plus 全局多语言与主题生命周期初始化
 * 并在页面首次刷新认证会话校验期间展示柔和的品牌加载动画
 */
const { t } = useI18n()
const themeStore = useThemeStore()
const localeStore = useLocaleStore()
const authStore = useAuthStore()
const noteStore = useNoteStore()
const router = useRouter()

onMounted(() => {
  themeStore.initTheme()
  if (typeof document !== 'undefined') {
    document.documentElement.lang = localeStore.locale
  }

  onUnauthorized(() => {
    authStore.clearLocalAuth()
    noteStore.reset()
    if (router.currentRoute.value.name !== 'login' && router.currentRoute.value.name !== 'share') {
      router.replace({ name: 'login' })
    }
  })
})
</script>

<template>
  <el-config-provider :locale="localeStore.elementLocale">
    <Transition name="candy-fade">
      <div
        v-if="!authStore.initialized"
        data-testid="app-init-loading"
        class="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-slate-50/95 backdrop-blur-sm dark:bg-slate-950/95"
      >
        <div class="relative flex h-16 w-16 items-center justify-center">
          <div
            class="absolute inset-0 rounded-full border-2 border-rose-500/20 border-t-rose-500 animate-spin"
          />
          <div
            class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 via-pink-500 to-amber-400 shadow-lg shadow-rose-500/25 animate-pulse"
          >
            <svg
              class="h-5 w-5 text-white"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
            >
              <path stroke-linecap="round" stroke-linejoin="round" d="M7 7h10M7 12h10M7 17h6" />
              <circle cx="17.5" cy="17" r="2" fill="currentColor" stroke="none" />
            </svg>
          </div>
        </div>

        <div class="flex flex-col items-center gap-1.5">
          <span class="text-sm font-medium text-slate-600 dark:text-slate-300">
            {{ t('common.initializing') }}
          </span>
          <div class="flex items-center gap-1.5">
            <span class="candy-loading-dot h-1.5 w-1.5 rounded-full bg-rose-500" style="animation-delay: 0ms" />
            <span class="candy-loading-dot h-1.5 w-1.5 rounded-full bg-pink-500" style="animation-delay: 180ms" />
            <span class="candy-loading-dot h-1.5 w-1.5 rounded-full bg-amber-400" style="animation-delay: 360ms" />
          </div>
        </div>
      </div>
    </Transition>

    <router-view />
  </el-config-provider>
</template>
