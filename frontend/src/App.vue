<!-- Renders the workspace shell, navigation, and goal notifications. Loads shared data and manages dialog dismissal and focus. -->
<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { Activity, CalendarDays, CircleHelp, ClipboardList, Dumbbell, LayoutDashboard, Menu, Pizza, Settings, Target, Trophy, X } from 'lucide-vue-next'
import { useFitness } from './store'
import { goalCompletionSummary, goalMeasurement } from './ui'

const store = useFitness()
const route = useRoute()
const open = ref(false)
const menu = ref<HTMLButtonElement>()
const main = ref<HTMLElement>()
const celebrationDialog = ref<HTMLDialogElement>()
const dismissGoalButton = ref<HTMLButtonElement>()
const showGoalUpdate = computed(() => Boolean(store.completedGoals.length || store.improvedGoals.length))
const goalUpdateTitle = computed(() => {
  const count = store.completedGoals.length
  if (count === 0) return 'Goal progress'
  return count === 1 ? 'Goal complete!' : 'Goals complete!'
})
const ready = ref(false)
// Give the CSS animation a spread of colors, starting points, and delays.
const confettiColors = ['#f9b233', '#e85d75', '#6759d1', '#249a77', '#3487dd']
const confetti = Array.from({ length: 20 }, (_, index) => ({
  '--color': confettiColors[index % confettiColors.length],
  '--drift': `${(index % 5 - 2) * 24}px`,
  '--delay': `${index * 24}ms`,
  '--fall': `${85 + (index % 4) * 22}px`,
  left: `${8 + index * 4.4}%`
}))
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
// Open the native dialog after Vue has rendered its heading and dismiss button.
watch(showGoalUpdate, (visible) => {
  if (visible) celebrationDialog.value?.showModal()
  else celebrationDialog.value?.close()
}, { flush: 'post' })

async function dismissGoalUpdate() {
  // Keep the dialog open between notifications and focus the new dismiss button.
  if (store.completedGoals.length) {
    store.completedGoals = []
    if (store.improvedGoals.length) {
      await nextTick()
      dismissGoalButton.value?.focus()
    }
  } else {
    store.improvedGoals = []
  }
}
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
  <dialog ref="celebrationDialog" class="celebration-dialog" aria-labelledby="celebration-title"
    @cancel.prevent="dismissGoalUpdate">
    <div role="status">
      <div v-if="showGoalUpdate" :key="goalUpdateTitle" class="celebration">
        <div v-if="store.completedGoals.length" class="celebration-confetti" aria-hidden="true">
          <span v-for="(piece, index) in confetti" :key="index" :style="piece"></span>
        </div>
        <span class="celebration-icon">
          <Trophy v-if="store.completedGoals.length" :size="22" aria-hidden="true" />
          <Target v-else :size="22" aria-hidden="true" />
        </span>
        <div class="celebration-copy">
          <strong id="celebration-title">{{ goalUpdateTitle }}</strong>
          <ul v-if="store.completedGoals.length" class="celebration-goals">
            <li v-for="goal in store.completedGoals" :key="goal.id">
              <strong>{{ goal.name }}</strong>
              <p>{{ goalCompletionSummary(goal, store.preferences) }}</p>
            </li>
          </ul>
          <ul v-else class="celebration-goals">
            <li v-for="goal in store.improvedGoals" :key="goal.id">
              <strong>{{ goal.name }}</strong>
              <p>{{ goal.previousPercent }}% → {{ goal.percent }}%</p>
              <div class="goal-update-track" role="progressbar" :aria-label="goal.name"
                :aria-valuenow="goal.percent" aria-valuemin="0" aria-valuemax="100">
                <span :style="{ '--progress-from': goal.previousPercent / 100, '--progress-to': goal.percent / 100 }"></span>
              </div>
              <p>{{ goalMeasurement(goal.kind, goal.current, store.preferences) }} / {{ goalMeasurement(goal.kind, goal.target, store.preferences) }}</p>
            </li>
          </ul>
        </div>
        <button ref="dismissGoalButton" class="icon-btn" type="button"
          :aria-label="store.completedGoals.length ? 'Dismiss goal celebration' : 'Dismiss goal progress'" @click="dismissGoalUpdate">
          <X :size="17" aria-hidden="true" />
        </button>
      </div>
    </div>
  </dialog>
</template>
