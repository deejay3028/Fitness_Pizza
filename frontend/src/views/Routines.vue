<script setup lang="ts">
import { ref } from 'vue'
import { ClipboardList, Play, Plus, Trash2 } from 'lucide-vue-next'
import { useFitness } from '../store'
import PageHeading from '../components/PageHeading.vue'

const store = useFitness()
const pending = ref('')
const error = ref('')
async function remove(id: string, name: string) {
  if (!window.confirm('Delete the routine “' + name + '”?')) return
  pending.value = id
  error.value = ''
  try {
    await store.remove('routines', id)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    pending.value = ''
  }
}
</script>
<template>
  <PageHeading title="Routines" description="Save a strength workout plan and reuse it when you train.">
    <RouterLink class="btn primary" to="/routines/new"><Plus :size="18" /> New routine</RouterLink>
  </PageHeading>
  <p v-if="error" class="notice error" role="alert">{{ error }}</p>
  <div v-if="store.routines.length" class="card-grid">
    <article v-for="routine in store.routines" :key="routine.id" class="panel choice">
      <span class="tile lavender"><ClipboardList :size="22" /></span>
      <h2>{{ routine.name }}</h2>
      <ul class="exercise-list"><li v-for="(exercise, index) in routine.exercises" :key="index">
        <span>{{ exercise.name }}</span><small>{{ exercise.sets }} × {{ exercise.reps }}</small>
      </li></ul>
      <div class="row-actions">
        <RouterLink class="btn primary" :to="{ path: '/log/strength', query: { routine: routine.id } }"><Play :size="17" /> Start</RouterLink>
        <RouterLink class="btn secondary" :to="'/routines/' + routine.id + '/edit'" :aria-label="'Edit ' + routine.name">Edit</RouterLink>
        <button class="icon-btn danger-text" type="button" :aria-label="'Delete ' + routine.name" :disabled="pending === routine.id"
          @click="remove(routine.id, routine.name)"><Trash2 :size="18" /></button>
      </div>
    </article>
  </div>
  <div v-else class="panel empty"><ClipboardList :size="30" /><p>You have no saved routines yet.</p>
    <RouterLink class="btn secondary" to="/routines/new">Create a routine</RouterLink>
  </div>
</template>
