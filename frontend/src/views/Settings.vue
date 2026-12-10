<!-- Edits the demo profile name and preferred units for weight and distance. -->
<script setup lang="ts">
import { ref } from 'vue'
import { Watch } from 'lucide-vue-next'
import { preferencesSchema } from '../../../shared/model'
import { useFitness } from '../store'
import { check } from '../forms'
import PageHeading from '../components/PageHeading.vue'

const store = useFitness()
const form = ref({ ...store.preferences })
const busy = ref(false)
const error = ref('')
async function save() {
  busy.value = true
  error.value = ''
  try {
    await store.save('preferences', check(preferencesSchema, form.value), 'demo', 'Preferences saved.')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <PageHeading title="Settings" description="Manage your demo profile and measurement units." />
  <form class="form-stack" @submit.prevent="save">
    <section class="panel form-panel">
      <h2>Profile and units</h2>
      <div class="fields">
        <label>Display name <input v-model="form.name" required maxlength="100"></label>
        <label>Weight units <select v-model="form.weight"><option value="lb">Pounds (lb)</option><option value="kg">Kilograms (kg)</option></select></label>
        <label>Distance units <select v-model="form.distance"><option value="mi">Miles (mi)</option><option value="km">Kilometers (km)</option></select></label>
      </div>
      <p v-if="error" class="notice error" role="alert">{{ error }}</p>
      <div class="form-actions"><button class="btn primary" :disabled="busy">{{ busy ? 'Saving…' : 'Save preferences' }}</button></div>
    </section>
    <section class="panel form-panel">
      <div class="panel-heading"><h2><Watch :size="21" /> Wearable integration</h2><span class="tag">Preview</span></div>
      <p class="muted">Automatic synchronization is not yet available. Enter workouts manually in Log Workout.</p>
    </section>
  </form>
</template>
