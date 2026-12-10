<!-- Lists goals with progress and status, and provides controls to edit or delete them. -->
<script setup lang="ts">
import { Plus, Target, Trash2 } from 'lucide-vue-next'
import { ref } from 'vue'
import { useFitness } from '../store'
import { formatDate, titleCase } from '../ui'
import GoalProgress from '../components/GoalProgress.vue'
import PageHeading from '../components/PageHeading.vue'

const store = useFitness()
const pending = ref('')
const error = ref('')
async function remove(id: string, name: string) {
  if (!window.confirm('Delete the goal “' + name + '”?')) return
  pending.value = id
  error.value = ''
  try {
    await store.remove('goals', id)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    pending.value = ''
  }
}
</script>
<template>
  <PageHeading title="Personal Goals" description="Set a target and see your progress as you log workouts.">
    <RouterLink class="btn primary" to="/goals/new"><Plus :size="18" /> New goal</RouterLink>
  </PageHeading>
  <p v-if="error" class="notice error" role="alert">{{ error }}</p>
  <div v-if="store.progress.length" class="panel overview-panel">
    <article v-for="goal in store.progress" :key="goal.id" class="record-row">
      <div>
        <GoalProgress :goal="goal" :preferences="store.preferences" />
        <div class="record-meta">
          <span v-if="goal.percent === 100" class="tag complete">Complete</span>
          <span v-else-if="goal.kind !== 'weekly' && goal.end < store.today" class="tag">Ended</span>
          <span v-else-if="goal.kind === 'distance' && goal.start > store.today" class="tag">Upcoming</span>
          <span v-else class="tag">In progress</span>
          <p v-if="goal.kind === 'weekly'">Workouts per week · Monday through Sunday</p>
          <p v-else-if="goal.kind === 'distance'">{{ titleCase(goal.activity) }} · {{ formatDate(goal.start) }} – {{ formatDate(goal.end) }}</p>
          <p v-else>{{ goal.exercise }} · By {{ formatDate(goal.end) }}</p>
        </div>
      </div>
      <div class="row-actions">
        <RouterLink class="btn secondary" :to="'/goals/' + goal.id + '/edit'" :aria-label="'Edit ' + goal.name">Edit</RouterLink>
        <button class="icon-btn danger-text" type="button" :disabled="pending === goal.id" :aria-label="'Delete ' + goal.name"
          @click="remove(goal.id, goal.name)"><Trash2 :size="18" /></button>
      </div>
    </article>
  </div>
  <div v-else class="panel empty"><Target :size="30" /><p>You have no goals yet.</p>
    <RouterLink to="/goals/new" class="btn secondary">Set your first goal</RouterLink>
  </div>
</template>
