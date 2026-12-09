<script setup lang="ts">
import { Activity, CalendarDays, Dumbbell, Plus, Route, Target } from 'lucide-vue-next'
import { computed } from 'vue'
import { displayNumber, toDistance, weeklyStats } from '../../../shared/metrics'
import { useFitness } from '../store'
import { formatDate } from '../ui'
import GoalProgress from '../components/GoalProgress.vue'
import WeeklyChart from '../components/WeeklyChart.vue'
import WorkoutRows from '../components/WorkoutRows.vue'

const store = useFitness()
const stats = computed(() => weeklyStats(store.workouts, store.today))
const cards = computed(() => [
  { label: 'Workouts this week', value: stats.value.total, icon: Activity, color: 'lavender' },
  { label: 'Weekly cardio distance', value: displayNumber(toDistance(stats.value.distance, store.preferences.distance)),
    unit: store.preferences.distance, icon: Route, color: 'mint' },
  { label: 'Weekly strength sessions', value: stats.value.strength, icon: Dumbbell, color: 'butter' }
])
const recent = computed(() => store.workouts.slice(0, 4))
const active = computed(() => store.progress.filter(goal =>
  goal.percent < 100 && (goal.kind === 'weekly' || goal.end >= store.today) &&
  (goal.kind !== 'distance' || goal.start <= store.today)).slice(0, 3))
const period = computed(() => formatDate(stats.value.days[0].date, { month: 'short', day: 'numeric' }) + ' – ' +
  formatDate(stats.value.days[6].date, { month: 'short', day: 'numeric' }))
</script>

<template>
  <section class="hero">
    <div><p class="hero-date"><CalendarDays :size="17" /> {{ formatDate(store.today, { weekday: 'long', month: 'long', day: 'numeric' }) }}</p>
      <h1>Welcome, {{ store.preferences.name }}!</h1>
      <p>Your workouts, goals, and progress for the week.</p>
    </div>
    <RouterLink to="/log" class="btn primary"><Plus :size="19" /> Start a workout</RouterLink>
  </section>

  <div class="stat-grid">
    <article v-for="card in cards" :key="card.label" class="panel stat-card">
      <div class="stat-top"><h2>{{ card.label }}</h2><span :class="['tile', card.color]"><component :is="card.icon" :size="20" /></span></div>
      <p class="stat-value">{{ card.value }} <small v-if="card.unit">{{ card.unit }}</small></p>
    </article>
  </div>

  <div class="overview-grid">
    <section class="panel overview-panel"><div class="panel-heading"><div><h2>Weekly activity</h2><p>Workout sessions by day</p></div><span class="period"><CalendarDays :size="15" />{{ period }}</span></div>
      <WeeklyChart :days="stats.days" />
    </section>
    <section class="panel overview-panel"><div class="panel-heading"><div><h2>Active goals</h2><p>Progress toward your targets</p></div><RouterLink class="text-link" to="/goals">View goals</RouterLink></div>
      <GoalProgress v-for="goal in active" :key="goal.id" :goal="goal" :preferences="store.preferences" />
      <div v-if="!active.length" class="empty compact"><Target :size="24" /><p>No active goals.</p><RouterLink class="text-link" to="/goals/new">Set a goal</RouterLink></div>
    </section>
  </div>

  <section class="panel overview-panel">
    <div class="panel-heading"><div><h2>Recent workouts</h2><p>Your latest recorded sessions</p></div><RouterLink class="text-link" to="/history">View history</RouterLink></div>
    <WorkoutRows v-if="recent.length" :workouts="recent" :preferences="store.preferences" />
    <div v-else class="empty compact"><Dumbbell :size="24" /><p>Your workouts will appear here after you log them.</p><RouterLink class="text-link" to="/log">Log a workout</RouterLink></div>
  </section>
</template>
