<!-- Displays a tracked goal's progress bar, percentage, and current value against its target. -->
<script setup lang="ts">
import { Target } from 'lucide-vue-next'
import type { Preferences, TrackedGoal } from '../../../shared/model'
import { goalMeasurement } from '../ui'

defineProps<{ goal: TrackedGoal; preferences: Preferences }>()
</script>

<template>
  <div class="goal-progress">
    <div class="goal-title"><span class="tile lavender"><Target :size="17" /></span><strong>{{ goal.name }}</strong><span>{{ goal.percent }}%</span></div>
    <progress :value="goal.percent" max="100" :aria-label="goal.name">{{ goal.percent }}%</progress>
    <div class="goal-measure">{{ goalMeasurement(goal.kind, goal.current, preferences) }} / {{ goalMeasurement(goal.kind, goal.target, preferences) }}</div>
  </div>
</template>
