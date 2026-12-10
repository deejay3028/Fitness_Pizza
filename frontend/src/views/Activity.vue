<!-- Lets users choose whether to log a strength or cardio workout. -->
<script setup lang="ts">
import { Activity, Dumbbell, Trophy } from 'lucide-vue-next'
import PageHeading from '../components/PageHeading.vue'
</script>
<template>
  <PageHeading title="Log Workout" description="Choose an activity to begin recording your session." />
  <div class="card-grid">
    <article class="panel choice"><span class="tile lavender"><Dumbbell :size="24" /></span>
      <h2>Strength training</h2><p>Record exercises, sets, weight, reps, and optional RPE.</p>
      <RouterLink to="/log/strength" class="btn primary">Log strength</RouterLink>
    </article>
    <article class="panel choice"><span class="tile mint"><Activity :size="24" /></span>
      <h2>Cardio</h2><p>Record distance, duration, and intensity for a run, walk, ride, or swim.</p>
      <RouterLink to="/log/cardio" class="btn primary">Log cardio</RouterLink>
    </article>
    <article class="panel choice"><span class="tile butter"><Trophy :size="24" /></span>
      <h2>Sports practice</h2><p>Planned support for practice and sport-specific activities.</p>
      <span class="tag">Coming soon</span>
    </article>
  </div>
</template>
