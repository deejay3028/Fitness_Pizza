import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { request } from './api'
import { defaultPreferences, type Goal, type Preferences, type Routine, type Saved, type Workout } from '../../shared/model'
import { goalProgress, localDate } from '../../shared/metrics'

export const useFitness = defineStore('fitness', () => {
  const workouts = ref<Saved<Workout>[]>([])
  const routines = ref<Saved<Routine>[]>([])
  const goals = ref<Saved<Goal>[]>([])
  const exercises = ref<Saved<{ name: string }>[]>([])
  const preferences = ref<Preferences>({ ...defaultPreferences })
  const loading = ref(true)
  const error = ref('')
  const notice = ref('')
  const today = ref(localDate())
  const progress = computed(() => goals.value.map(goal => ({ ...goal, ...goalProgress(goal, workouts.value, today.value) })))

  async function refresh() {
    loading.value = true
    error.value = ''
    try {
      const next = await Promise.all([
        request<Saved<Workout>[]>('workouts'), request<Saved<Routine>[]>('routines'),
        request<Saved<Goal>[]>('goals'), request<Preferences>('preferences/demo'),
        request<Saved<{name: string}>[]>('exercises')
      ])
      ;[workouts.value, routines.value, goals.value, preferences.value, exercises.value] = next
      today.value = localDate()
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : String(cause)
    } finally {
      loading.value = false
    }
  }

  async function save(resource: string, data: unknown, id?: string, message = 'Changes saved.') {
    await request(resource + (id ? '/' + id : ''), id ? 'PUT' : 'POST', data)
    notice.value = message
    await refresh()
  }

  async function remove(resource: string, id: string) {
    await request(resource + '/' + id, 'DELETE')
    notice.value = 'Record deleted.'
    await refresh()
  }

  return { workouts, routines, goals, exercises, preferences, today, progress, loading, error, notice, refresh, save, remove }
})
