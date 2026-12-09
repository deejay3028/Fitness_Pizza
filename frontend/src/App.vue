<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Activity, CalendarDays, CircleHelp, ClipboardList, Dumbbell, LayoutDashboard, Menu, Pizza, Settings, Target, X } from 'lucide-vue-next'
import { useFitness } from './store'

const store = useFitness()
const route = useRoute()
const open = ref(false)
const menu = ref<HTMLButtonElement>()
const main = ref<HTMLElement>()
const ready = ref(false)
const links = [
  { label: 'Overview', path: '/', icon: LayoutDashboard },
  { label: 'Log Workout', path: '/log', icon: Dumbbell },
  { label: 'Routines', path: '/routines', icon: ClipboardList },
  { label: 'History', path: '/history', icon: CalendarDays },
  { label: 'Goals', path: '/goals', icon: Target },
  { label: 'Settings', path: '/settings', icon: Settings }
]

async function initialize() {
  await store.refresh()
  ready.value = true
}
onMounted(initialize)
watch(() => route.path, async () => {
  open.value = false
  await nextTick()
  main.value?.focus()
})

function closeMenu() {
  if (!open.value) return
  open.value = false
  menu.value?.focus()
}
</script>

<template>
  <a href="#main" class="skip">Skip to content</a>
  <div class="shell" @keydown.esc="closeMenu">
    <aside class="sidebar">
      <div class="brand-row">
        <RouterLink to="/" class="brand">
          <span class="brand-icon"><Pizza :size="23" /></span>
          <span>Fitness<span class="brand-accent"> Pizza</span></span>
        </RouterLink>
        <button ref="menu" class="mobile-toggle" type="button" aria-controls="navigation" :aria-expanded="open"
          :aria-label="open ? 'Close navigation' : 'Open navigation'" @click="open = !open">
          <X v-if="open" :size="22" /><Menu v-else :size="22" />
        </button>
      </div>
      <nav id="navigation" :class="{ open }" aria-label="Main navigation">
        <RouterLink v-for="item in links" :key="item.path" :to="item.path"
          :class="{ selected: route.meta.section === item.label }" :aria-current="route.meta.section === item.label ? 'page' : undefined"
          @click="open = false">
          <component :is="item.icon" :size="19" /><span>{{ item.label }}</span>
        </RouterLink>
      </nav>
      <div class="sidebar-footer"><span class="avatar"><Activity :size="18" /></span>
        <div><strong>{{ store.preferences.name }}</strong><small>Demo account</small></div>
      </div>
    </aside>
    <div class="workspace">
      <header class="topbar"><span>My workspace</span><span class="top-divider">/</span><strong>{{ route.meta.section }}</strong></header>
      <main id="main" ref="main" tabindex="-1" class="content">
        <div v-if="store.notice" class="notice success" role="status">
          {{ store.notice }} <button class="icon-btn" aria-label="Dismiss message" @click="store.notice = ''"><X :size="17" /></button>
        </div>
        <div v-if="store.error" class="notice error" role="alert">
          <span><CircleHelp :size="18" /> {{ store.error }}</span>
          <button class="btn secondary" @click="initialize">Retry</button>
        </div>
        <p v-else-if="!ready" class="notice" role="status">Loading your workspace…</p>
        <RouterView v-else :key="route.fullPath" />
      </main>
    </div>
  </div>
</template>
