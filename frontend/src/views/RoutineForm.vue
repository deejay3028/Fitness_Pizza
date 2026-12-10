<!-- Edits an ordered list of routine exercises and validates the template before saving. -->
<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-vue-next'
import { routineSchema, type Routine } from '../../../shared/model'
import { fromWeight } from '../../../shared/metrics'
import { useFitness } from '../store'
import { check, inputAmount, measurement, quantity } from '../forms'
import { weightValue } from '../ui'
import PageHeading from '../components/PageHeading.vue'

const store = useFitness()
const route = useRoute()
const router = useRouter()
const id = typeof route.params.id === 'string' ? route.params.id : undefined
const record = store.routines.find(item => item.id === id)
const unit = store.preferences.weight
const name = ref(record?.name ?? '')
let key = 0
// Keep row keys stable when exercises move and retain the original weight for saving.
function row(exercise: Routine['exercises'][number] = { name: '', sets: 3, reps: 8 }) {
  return { ...exercise, key: ++key, original: exercise.weight,
    weight: exercise.weight === undefined ? undefined : inputAmount(weightValue(exercise.weight, unit)) }
}
const exercises = ref(record ? record.exercises.map(row) : [row()])
const busy = ref(false)
const error = ref('')
function move(index: number, offset: number) {
  const [exercise] = exercises.value.splice(index, 1)
  exercises.value.splice(index + offset, 0, exercise)
}
async function save() {
  error.value = ''
  busy.value = true
  try {
    const data = check(routineSchema, { name: name.value, exercises: exercises.value.map(exercise => ({
      name: exercise.name, sets: quantity(exercise.sets), reps: quantity(exercise.reps),
      weight: exercise.weight === undefined || (exercise.weight as unknown) === '' ? undefined :
        measurement(exercise.weight, exercise.original, value => weightValue(value, unit), value => fromWeight(value, unit))
    })) })
    await store.save('routines', data, id, 'Routine saved.')
    await router.push('/routines')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <PageHeading :title="id ? 'Edit routine' : 'New routine'" description="Plan the exercises and targets for a strength workout." />
  <div v-if="id && !record" class="panel empty"><p>Routine not found.</p><RouterLink class="btn secondary" to="/routines">Back to routines</RouterLink></div>
  <form v-else class="form-stack" @submit.prevent="save">
    <section class="panel form-panel"><label>Routine name <input v-model="name" required maxlength="100" placeholder="e.g. Upper Body Strength"></label></section>
    <datalist id="routine-exercises"><option v-for="item in store.exercises" :key="item.id" :value="item.name" /></datalist>
    <section v-for="(exercise, index) in exercises" :key="exercise.key" class="panel form-panel exercise-panel">
      <div class="panel-heading"><h2>Exercise {{ index + 1 }}</h2>
        <div class="row-actions">
          <button class="icon-btn" type="button" :disabled="index === 0" :aria-label="'Move exercise ' + (index + 1) + ' up'" @click="move(index, -1)"><ChevronUp :size="18" /></button>
          <button class="icon-btn" type="button" :disabled="index === exercises.length - 1" :aria-label="'Move exercise ' + (index + 1) + ' down'" @click="move(index, 1)"><ChevronDown :size="18" /></button>
          <button class="icon-btn danger-text" type="button" :disabled="exercises.length === 1" :aria-label="'Remove exercise ' + (index + 1)" @click="exercises.splice(index, 1)"><Trash2 :size="18" /></button>
        </div>
      </div>
      <div class="fields">
        <label>Exercise name <input v-model="exercise.name" list="routine-exercises" maxlength="100" required></label>
        <label>Target sets <input v-model.number="exercise.sets" type="number" min="1" max="30" required></label>
        <label>Target reps <input v-model.number="exercise.reps" type="number" min="1" max="1000" required></label>
        <label>Target weight ({{ unit }}, optional) <input v-model.number="exercise.weight" type="number" min="0" step="any"></label>
      </div>
    </section>
    <button class="btn secondary align-start" type="button" :disabled="exercises.length >= 30" @click="exercises.push(row())"><Plus :size="17" /> Add exercise</button>
    <p v-if="error" class="notice error" role="alert">{{ error }}</p>
    <div class="form-actions"><RouterLink class="btn secondary" to="/routines">Cancel</RouterLink>
      <button class="btn primary" :disabled="busy">{{ busy ? 'Saving…' : 'Save routine' }}</button>
    </div>
  </form>
</template>
