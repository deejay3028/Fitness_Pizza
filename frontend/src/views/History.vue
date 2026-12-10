<!-- Displays recorded workouts in completion order and filters them by category and date range. -->
<script setup lang="ts">
import { CalendarDays, Plus } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { filterWorkouts } from '../../../shared/metrics'
import { useFitness } from '../store'
import PageHeading from '../components/PageHeading.vue'
import WorkoutRows from '../components/WorkoutRows.vue'

const store = useFitness()
const kind = ref('')
const start = ref('')
const end = ref('')
const invalidRange = computed(() => !!start.value && !!end.value && start.value > end.value)
// Filter the API's newest-first list without changing its completion order.
const workouts = computed(() => filterWorkouts(store.workouts, kind.value, start.value, end.value))
function reset() {
  kind.value = ''
  start.value = ''
  end.value = ''
}
</script>
<template>
  <PageHeading title="Workout History" description="Browse, review, and update your recorded workouts.">
    <RouterLink class="btn primary" to="/log"><Plus :size="18" /> Log workout</RouterLink>
  </PageHeading>
  <section class="panel form-panel filters" aria-label="Workout filters">
    <label>Activity category <select v-model="kind"><option value="">All activities</option><option value="strength">Strength</option><option value="cardio">Cardio</option></select></label>
    <label>From <input v-model="start" type="date"></label>
    <label>To <input v-model="end" type="date"></label>
    <button class="btn secondary" type="button" @click="reset">Clear filters</button>
  </section>
  <p v-if="invalidRange" class="notice error" role="alert">The end date must follow the start date.</p>
  <section v-else class="panel overview-panel">
    <div class="panel-heading"><h2>Recorded workouts</h2><span class="period" aria-live="polite">{{ workouts.length }} {{ workouts.length === 1 ? 'session' : 'sessions' }}</span></div>
    <WorkoutRows v-if="workouts.length" :workouts="workouts" :preferences="store.preferences" />
    <div v-else class="empty compact"><CalendarDays :size="26" />
      <p>{{ store.workouts.length ? 'No workouts match these filters.' : 'Your first recorded workout will appear here.' }}</p>
    </div>
  </section>
</template>
