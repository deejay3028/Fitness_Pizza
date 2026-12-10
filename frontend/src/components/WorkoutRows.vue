<!-- Renders linked workout rows with completion timestamps and summaries in the user's preferred units. -->
<script setup lang="ts">
import { Bike, Dumbbell, Footprints, Waves } from 'lucide-vue-next'
import type { Preferences, Saved, Workout } from '../../../shared/model'
import { formatDate, formatWorkoutTime, titleCase, workoutSummary } from '../ui'

defineProps<{ workouts: Saved<Workout>[]; preferences: Preferences }>()
const icons = { running: Footprints, walking: Footprints, cycling: Bike, swimming: Waves }
</script>

<template>
  <div class="workout-list">
    <div v-for="workout in workouts" :key="workout.id" class="workout-row">
      <div class="workout-name">
        <span :class="['tile', workout.kind === 'strength' ? 'lavender' : 'mint']">
          <component :is="workout.kind === 'strength' ? Dumbbell : icons[workout.activity]" :size="20" />
        </span>
        <div><strong>{{ workout.name }}</strong><small>{{ workout.kind === 'strength' ? 'Strength' : titleCase(workout.activity) }}</small></div>
      </div>
      <span class="workout-metrics">{{ workoutSummary(workout, preferences) }}</span>
      <time :datetime="workout.time ? workout.date + 'T' + workout.time : workout.date">
        {{ formatDate(workout.date) }}
        <small v-if="workout.time">{{ formatWorkoutTime(workout.time) }}</small>
        <small v-else>Time not recorded</small>
      </time>
      <RouterLink class="text-link" :to="'/history/' + workout.id" :aria-label="'View ' + workout.name">View details</RouterLink>
    </div>
  </div>
</template>
