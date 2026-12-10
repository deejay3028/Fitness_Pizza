<!-- Creates and edits weekly, distance, and lifting goals. Converts targets to stored units before validation and saving. -->
<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { goalSchema, type Goal } from '../../../shared/model'
import { fromDistance, fromWeight, toDistance, weekDates } from '../../../shared/metrics'
import { useFitness } from '../store'
import { check, inputAmount, measurement, quantity } from '../forms'
import { weightValue } from '../ui'
import PageHeading from '../components/PageHeading.vue'

const store = useFitness()
const route = useRoute()
const router = useRouter()
const id = typeof route.params.id === 'string' ? route.params.id : undefined
const record = store.goals.find(item => item.id === id)
const kind = ref<Goal['kind']>(record?.kind ?? 'weekly')
const name = ref(record?.name ?? '')
const showDistance = (value: number) => toDistance(value, store.preferences.distance)
const showWeight = (value: number) => weightValue(value, store.preferences.weight)
const target = ref(record && inputAmount(record.kind === 'distance' ? showDistance(record.target) :
  record.kind === 'lift' ? showWeight(record.target) : record.target))
const activity = ref<'running' | 'cycling'>(record?.kind === 'distance' ? record.activity : 'running')
const exercise = ref(record?.kind === 'lift' ? record.exercise : '')
const start = ref(record?.kind === 'distance' ? record.start : store.today)
const end = ref(record && record.kind !== 'weekly' ? record.end : weekDates(store.today)[6])
const unit = computed(() => kind.value === 'weekly' ? 'workouts' :
  kind.value === 'distance' ? store.preferences.distance : store.preferences.weight)
const busy = ref(false)
const error = ref('')

async function save() {
  error.value = ''
  busy.value = true
  try {
    // The previous target is only comparable when the goal type and its units match.
    const original = record?.kind === kind.value ? record.target : undefined
    const base = { name: name.value }
    let data: Goal
    if (kind.value === 'distance') {
      data = { ...base, kind: kind.value, activity: activity.value, start: start.value, end: end.value,
        target: measurement(target.value, original, showDistance, value => fromDistance(value, store.preferences.distance)) }
    } else if (kind.value === 'lift') {
      data = { ...base, kind: kind.value, exercise: exercise.value, end: end.value,
        target: measurement(target.value, original, showWeight, value => fromWeight(value, store.preferences.weight)) }
    } else {
      data = { ...base, kind: kind.value, target: quantity(target.value) }
    }
    await store.save('goals', check(goalSchema, data), id, 'Goal saved.')
    await router.push('/goals')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <PageHeading :title="id ? 'Edit goal' : 'New goal'" description="Choose what to measure and set a target." />
  <div v-if="id && !record" class="panel empty"><p>Goal not found.</p><RouterLink to="/goals" class="btn secondary">Back to goals</RouterLink></div>
  <form v-else class="form-stack" @submit.prevent="save">
    <section class="panel form-panel">
      <div class="fields">
        <label>Goal name <input v-model="name" required maxlength="100" placeholder="e.g. Build a consistent routine"></label>
        <label>Goal type <select v-model="kind">
          <option value="weekly">Workouts per week</option><option value="distance">Run or cycle a distance</option><option value="lift">Reach a lifting weight</option>
        </select></label>
        <label>Target ({{ unit }}) <input v-model.number="target" type="number" :min="kind === 'weekly' ? 1 : 0" :step="kind === 'weekly' ? 1 : 'any'" required></label>
        <label v-if="kind === 'distance'">Activity <select v-model="activity"><option value="running">Running</option><option value="cycling">Cycling</option></select></label>
        <label v-if="kind === 'lift'">Exercise <input v-model="exercise" required list="goal-exercises" maxlength="100">
          <datalist id="goal-exercises"><option v-for="item in store.exercises" :key="item.id" :value="item.name" /></datalist>
        </label>
        <label v-if="kind === 'distance'">Start date <input v-model="start" type="date" required></label>
        <label v-if="kind !== 'weekly'">{{ kind === 'lift' ? 'Deadline' : 'End date' }}
          <input v-model="end" type="date" :min="kind === 'distance' ? start : undefined" required>
        </label>
      </div>
      <p v-if="kind === 'weekly'" class="callout">This target repeats every week. Progress resets each Monday.</p>
    </section>
    <p v-if="error" class="notice error" role="alert">{{ error }}</p>
    <div class="form-actions"><RouterLink to="/goals" class="btn secondary">Cancel</RouterLink>
      <button class="btn primary" :disabled="busy">{{ busy ? 'Saving…' : 'Save goal' }}</button></div>
  </form>
</template>
