// Loads and saves shared fitness records. Recalculates goal progress and queues notifications after saves.
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { request } from './api'
import { defaultPreferences, type Goal, type Preferences, type Routine, type Saved, type TrackedGoal, type Workout } from '../../shared/model'
import { goalProgress, localDate } from '../../shared/metrics'

// Keep a shared snapshot so the dashboard and history use the same records.
export const useFitness = defineStore('fitness', () => {
  const workouts = ref<Saved<Workout>[]>([])
  const routines = ref<Saved<Routine>[]>([])
  const goals = ref<Saved<Goal>[]>([])
  const exercises = ref<Saved<{ name: string }>[]>([])
  const preferences = ref<Preferences>({ ...defaultPreferences })
  const error = ref('')
  const notice = ref('')
  const completedGoals = ref<Saved<Goal>[]>([])
  const improvedGoals = ref<(TrackedGoal & { id: string; previousPercent: number })[]>([])
  const today = ref(localDate())
  const progress = computed(() => goals.value.map(goal => ({
    ...goal,
    ...goalProgress(goal, workouts.value, today.value)
  })))

  async function refresh() {
    error.value = ''
    try {
      const [nextWorkouts, nextRoutines, nextGoals, nextPreferences, nextExercises] = await Promise.all([
        request<Saved<Workout>[]>('workouts'),
        request<Saved<Routine>[]>('routines'),
        request<Saved<Goal>[]>('goals'),
        request<Preferences>('preferences/demo'),
        request<Saved<{ name: string }>[]>('exercises')
      ])
      workouts.value = nextWorkouts
      routines.value = nextRoutines
      goals.value = nextGoals
      preferences.value = nextPreferences
      exercises.value = nextExercises
      today.value = localDate()
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : String(cause)
    }
  }

  async function save(resource: string, data: unknown, id?: string, message = 'Changes saved.') {
    // Compare the goals before the write with fresh API data after it.
    const canCompleteGoal = resource === 'workouts' || resource === 'goals'
    const progressBeforeSave = canCompleteGoal ? new Map(
      progress.value.map(goal => [goal.id, goal])
    ) : undefined
    const path = id ? resource + '/' + id : resource
    const method = id ? 'PUT' : 'POST'
    await request(path, method, data)
    notice.value = message
    await refresh()
    if (progressBeforeSave) {
      const newlyCompleted = progress.value
        .filter(goal => goal.percent === 100 && progressBeforeSave.get(goal.id)?.percent !== 100)
      // Celebrate partial progress when logging a new workout.
      const newlyImproved = resource === 'workouts' && !id ? progress.value.flatMap(goal => {
        const before = progressBeforeSave.get(goal.id)
        return before && goal.percent < 100 && goal.current > before.current
          ? [{ ...goal, previousPercent: before.percent }]
          : []
      }) : []
      if (newlyCompleted.length || newlyImproved.length) {
        completedGoals.value = newlyCompleted
        improvedGoals.value = newlyImproved
        notice.value = ''
      }
    }
  }

  async function remove(resource: string, id: string) {
    await request(resource + '/' + id, 'DELETE')
    notice.value = 'Record deleted.'
    await refresh()
  }

  return { workouts, routines, goals, exercises, preferences, today, progress, error, notice, completedGoals, improvedGoals, refresh, save, remove }
})
