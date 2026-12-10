<!-- Shows a saved workout and its strength sets or cardio metrics, with edit and delete actions. -->
<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Pencil, Trash2 } from 'lucide-vue-next'
import { displayNumber, pace, toDistance } from '../../../shared/metrics'
import { useFitness } from '../store'
import { formatDate, formatWeight, formatWorkoutTime, titleCase, workoutSummary } from '../ui'
import PageHeading from '../components/PageHeading.vue'

const store = useFitness()
const route = useRoute()
const router = useRouter()
const id = String(route.params.id)
const workout = computed(() => store.workouts.find(item => item.id === id))
const busy = ref(false)
const error = ref('')
async function remove() {
  if (!window.confirm('Delete this workout?')) return
  busy.value = true
  error.value = ''
  try {
    await store.remove('workouts', id)
    await router.push('/history')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <RouterLink class="text-link back-link" to="/history">Back to history</RouterLink>
  <PageHeading :title="workout?.name ?? 'Workout not found'"
    :description="workout && (formatDate(workout.date) + (workout.time ? ' · ' + formatWorkoutTime(workout.time) : ''))">
    <div v-if="workout" class="row-actions">
      <RouterLink class="btn secondary" :to="'/history/' + id + '/edit'"><Pencil :size="17" /> Edit workout</RouterLink>
      <button class="btn secondary danger-text" :disabled="busy" @click="remove"><Trash2 :size="17" /> Delete</button>
    </div>
  </PageHeading>
  <p v-if="error" class="notice error" role="alert">{{ error }}</p>
  <div v-if="workout?.kind === 'strength'" class="form-stack">
    <p class="callout">{{ workoutSummary(workout, store.preferences) }}</p>
    <section v-for="(exercise, index) in workout.exercises" :key="index" class="panel form-panel">
      <h2>{{ exercise.name }}</h2>
      <table>
        <thead><tr><th scope="col">Set</th><th scope="col">Weight ({{ store.preferences.weight }})</th><th scope="col">Reps</th><th scope="col">RPE</th></tr></thead>
        <tbody><tr v-for="(set, setIndex) in exercise.sets" :key="setIndex">
          <th scope="row">{{ setIndex + 1 }}</th><td>{{ formatWeight(set.weight, store.preferences.weight) }}</td><td>{{ set.reps }}</td><td>{{ set.rpe ?? '—' }}</td>
        </tr></tbody>
      </table>
    </section>
  </div>
  <section v-else-if="workout?.kind === 'cardio'" class="panel form-panel">
    <h2>Cardio details</h2>
    <dl class="detail-grid">
      <div><dt>Activity</dt><dd>{{ titleCase(workout.activity) }}</dd></div>
      <div><dt>Distance</dt><dd>{{ displayNumber(toDistance(workout.distance, store.preferences.distance)) }} {{ store.preferences.distance }}</dd></div>
      <div><dt>Duration</dt><dd>{{ displayNumber(workout.duration) }} min</dd></div>
      <div><dt>Intensity</dt><dd>{{ titleCase(workout.intensity) }}</dd></div>
      <div><dt>Average pace</dt><dd>{{ pace(workout.duration, workout.distance, store.preferences.distance, workout.activity) ?? '—' }}</dd></div>
      <div v-if="workout.notes" class="full-width"><dt>Notes</dt><dd class="notes">{{ workout.notes }}</dd></div>
    </dl>
  </section>
</template>
