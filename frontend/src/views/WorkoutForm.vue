<!-- Creates or edits strength and cardio workouts, loads routine drafts, and validates entries before saving. -->
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Dumbbell, Plus, Trash2 } from 'lucide-vue-next'
import { activities, intensities, workoutSchema, type Cardio, type Strength, type Workout } from '../../../shared/model'
import { fromDistance, fromRoutine, fromWeight, pace, toDistance } from '../../../shared/metrics'
import { useFitness } from '../store'
import { check, inputAmount, measurement, quantity } from '../forms'
import { formatDate, formatWeight, titleCase, weightValue } from '../ui'
import PageHeading from '../components/PageHeading.vue'

const store = useFitness()
const route = useRoute()
const router = useRouter()
const id = typeof route.params.id === 'string' ? route.params.id : undefined
const record = store.workouts.find(workout => workout.id === id)
const kind = record?.kind ?? route.params.kind
const cardioMode = kind === 'cardio'
const initial = record?.kind === 'cardio' ? record : undefined
const weightUnit = store.preferences.weight
const distanceUnit = store.preferences.distance
const name = ref(record?.name ?? '')
const date = ref(record?.date ?? store.today)
const now = new Date()
const currentTime = [now.getHours(), now.getMinutes()].map(value => String(value).padStart(2, '0')).join(':')
const time = ref(id ? record?.time ?? '' : currentTime)
const activity = ref<Cardio['activity']>(initial?.activity ?? 'running')
const distance = ref<number | undefined>(initial && inputAmount(toDistance(initial.distance, distanceUnit)))
const duration = ref<number | undefined>(initial?.duration)
const intensity = ref<Cardio['intensity']>(initial?.intensity ?? 'moderate')
const notes = ref(initial?.notes ?? '')
const routineId = ref('')
const busy = ref(false)
const error = ref('')
let key = 0

// Build editable drafts from saved workouts or routines. Stable keys keep the
// inputs attached to the correct set as exercises and sets are removed.
function makeSet(set: Strength['exercises'][number]['sets'][number] = { weight: 0, reps: 8 }) {
  return {
    key: ++key,
    weight: inputAmount(weightValue(set.weight, weightUnit)),
    original: set.weight,
    reps: set.reps,
    rpe: set.rpe
  }
}

function makeExercise(exercise: Strength['exercises'][number] = { name: '', sets: [{ weight: 0, reps: 8 }] }) {
  return { key: ++key, name: exercise.name, sets: exercise.sets.map(makeSet) }
}

const exercises = ref(record?.kind === 'strength' ? record.exercises.map(makeExercise) : [makeExercise()])
const startingRoutine = typeof route.query.routine === 'string' ? route.query.routine : ''
if (!id && startingRoutine) {
  routineId.value = startingRoutine
  loadRoutine()
}

// Copy the routine into a workout draft so edits stay with this session.
function loadRoutine() {
  const routine = store.routines.find(item => item.id === routineId.value)
  if (!routine) return
  const workout = fromRoutine(routine, date.value)
  name.value = workout.name
  exercises.value = workout.exercises.map(makeExercise)
}

const canonicalDistance = computed(() => measurement(distance.value, initial?.distance,
  value => toDistance(value, distanceUnit), value => fromDistance(value, distanceUnit)))
const calculatedPace = computed(() => pace(quantity(duration.value), canonicalDistance.value, distanceUnit, activity.value))
watch(activity, (next, previous) => {
  if (!name.value || name.value === titleCase(previous)) name.value = titleCase(next)
})

// History arrives newest first, so the first eligible match gives the set reference.
function previous(exerciseName: string) {
  const requested = exerciseName.trim().toLowerCase()
  if (!requested) return
  for (const workout of store.workouts) {
    if (workout.kind !== 'strength' || workout.id === id || workout.date > date.value) continue
    const exercise = workout.exercises.find(item => item.name.toLowerCase() === requested)
    if (exercise) return {
      date: formatDate(workout.date),
      sets: exercise.sets.map(set => set.reps + ' × ' + formatWeight(set.weight, weightUnit) + ' ' + weightUnit).join(', ')
    }
  }
}

async function save() {
  busy.value = true
  error.value = ''
  try {
    const form: Workout = cardioMode ? {
      kind: 'cardio',
      name: name.value || titleCase(activity.value),
      date: date.value,
      time: time.value || undefined,
      activity: activity.value,
      distance: canonicalDistance.value,
      duration: quantity(duration.value),
      intensity: intensity.value,
      notes: notes.value
    } : {
      kind: 'strength',
      name: name.value || 'Strength Workout',
      date: date.value,
      time: time.value || undefined,
      exercises: exercises.value.map(exercise => ({
        name: exercise.name,
        sets: exercise.sets.map(set => ({
          weight: measurement(
            set.weight,
            set.original,
            value => weightValue(value, weightUnit),
            value => fromWeight(value, weightUnit)
          ),
          reps: quantity(set.reps),
          rpe: set.rpe === undefined || (set.rpe as unknown) === '' ? undefined : quantity(set.rpe)
        }))
      }))
    }
    await store.save('workouts', check(workoutSchema, form), id, id ? 'Workout updated.' : 'Workout saved.')
    await router.push(id ? '/history/' + id : '/history')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <PageHeading :title="id ? 'Edit workout' : cardioMode ? 'Log cardio' : 'Log strength training'"
    :description="cardioMode ? 'Record the details of your cardio session.' : 'Track the sets you completed for each exercise.'" />
  <div v-if="id && !record" class="panel empty"><p>Workout not found.</p><RouterLink class="btn secondary" to="/history">Back to history</RouterLink></div>
  <form v-else class="form-stack" @submit.prevent="save">
    <section class="panel form-panel">
      <h2>Session details</h2>
      <div class="fields">
        <label>Workout name <input v-model="name" maxlength="100" :placeholder="cardioMode ? titleCase(activity) : 'Strength Workout'"></label>
        <label>Workout date <input v-model="date" type="date" required></label>
        <label>Completion time <input v-model="time" type="time" :required="!id || Boolean(record?.time)"></label>
        <label v-if="!cardioMode && !id && store.routines.length">Load a routine
          <select v-model="routineId" @change="loadRoutine">
            <option value="">Select a saved routine</option>
            <option v-for="routine in store.routines" :key="routine.id" :value="routine.id">{{ routine.name }}</option>
          </select>
        </label>
      </div>
    </section>
    <section v-if="cardioMode" class="panel form-panel">
      <h2>Activity details</h2>
      <div class="fields">
        <label>Activity type <select v-model="activity"><option v-for="item in activities" :key="item" :value="item">{{ titleCase(item) }}</option></select></label>
        <label>Perceived intensity <select v-model="intensity"><option v-for="item in intensities" :key="item" :value="item">{{ titleCase(item) }}</option></select></label>
        <label>Distance ({{ distanceUnit }}) <input v-model.number="distance" type="number" min="0.000001" step="any" required></label>
        <label>Duration (minutes) <input v-model.number="duration" type="number" min="0.000001" step="any" required></label>
        <label>Average pace <input :value="calculatedPace ?? ''" readonly placeholder="Enter distance and duration"></label>
        <label class="full-width">Notes (optional) <textarea v-model="notes" rows="3" maxlength="2000"></textarea></label>
      </div>
    </section>
    <template v-else>
      <datalist id="exercise-names"><option v-for="item in store.exercises" :key="item.id" :value="item.name" /></datalist>
      <section v-for="(exercise, index) in exercises" :key="exercise.key" class="panel form-panel exercise-panel">
        <div class="panel-heading">
          <h2><Dumbbell :size="20" /> Exercise {{ index + 1 }}</h2>
          <button type="button" class="icon-btn danger-text" :aria-label="'Remove exercise ' + (index + 1)"
            :disabled="exercises.length === 1" @click="exercises.splice(index, 1)"><Trash2 :size="18" /></button>
        </div>
        <label>Exercise name <input v-model="exercise.name" list="exercise-names" required maxlength="100" placeholder="e.g. Bench Press"></label>
        <p v-if="previous(exercise.name)" class="callout">Previous session · {{ previous(exercise.name)?.date }} · {{ previous(exercise.name)?.sets }}</p>
        <fieldset v-for="(set, setIndex) in exercise.sets" :key="set.key" class="set-fields">
          <legend>Set {{ setIndex + 1 }}</legend>
          <label>Weight ({{ weightUnit }}) <input v-model.number="set.weight" type="number" min="0" step="any" required></label>
          <label>Reps <input v-model.number="set.reps" type="number" min="1" max="1000" required></label>
          <label>RPE (optional) <input v-model.number="set.rpe" type="number" min="1" max="10" step="any"></label>
          <button type="button" class="icon-btn danger-text" :disabled="exercise.sets.length === 1"
            :aria-label="'Remove set ' + (setIndex + 1)" @click="exercise.sets.splice(setIndex, 1)"><Trash2 :size="17" /></button>
        </fieldset>
        <button type="button" class="btn secondary" :disabled="exercise.sets.length >= 30" @click="exercise.sets.push(makeSet())"><Plus :size="17" />Add set</button>
      </section>
      <button type="button" class="btn secondary align-start" :disabled="exercises.length >= 30" @click="exercises.push(makeExercise())"><Plus :size="17" />Add exercise</button>
    </template>
    <p v-if="error" class="notice error" role="alert">{{ error }}</p>
    <div class="form-actions"><RouterLink class="btn secondary" :to="id ? '/history/' + id : '/log'">Cancel</RouterLink>
      <button class="btn primary" :disabled="busy">{{ busy ? 'Saving…' : id ? 'Save changes' : 'Save workout' }}</button>
    </div>
  </form>
</template>
