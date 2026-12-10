<!-- Draws weekly strength and cardio counts with Chart.js and provides the same data in a table. -->
<script setup lang="ts">
import { Chart, BarController, BarElement, CategoryScale, LinearScale, Tooltip } from 'chart.js'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { formatDate } from '../ui'

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip)
const props = defineProps<{ days: { date: string; strength: number; cardio: number }[] }>()
const canvas = ref<HTMLCanvasElement>()
let chart: Chart<'bar'> | undefined

function datasets() {
  return [
    { label: 'Strength', data: props.days.map(day => day.strength), backgroundColor: '#454fe5', borderRadius: 5, maxBarThickness: 27 },
    { label: 'Cardio', data: props.days.map(day => day.cardio), backgroundColor: '#a5a5fa', borderRadius: 5, maxBarThickness: 27 }
  ]
}

// Chart.js owns the canvas. Release the current chart before drawing new data.
function render() {
  chart?.destroy()
  if (!canvas.value) return
  chart = new Chart(canvas.value, {
    type: 'bar',
    data: {
      labels: props.days.map(day => formatDate(day.date, { weekday: 'short' })),
      datasets: datasets()
    },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        y: { beginAtZero: true, suggestedMax: 3, ticks: { precision: 0, color: '#5e6481' }, grid: { color: '#e9ebf4' }, border: { display: false } },
        x: { grid: { display: false }, ticks: { color: '#5e6481' }, border: { display: false } }
      }
    }
  })
}
onMounted(render)
watch(() => props.days, render)
onBeforeUnmount(() => chart?.destroy())
</script>

<template>
  <div class="chart-wrap"><canvas ref="canvas" aria-hidden="true"></canvas></div>
  <div class="chart-legend"><span><i></i> Strength</span><span><i></i> Cardio</span></div>
  <details class="chart-details"><summary>View activity data</summary>
    <table>
      <thead><tr><th scope="col">Day</th><th scope="col">Strength</th><th scope="col">Cardio</th></tr></thead>
      <tbody><tr v-for="day in days" :key="day.date"><th scope="row">{{ formatDate(day.date, { weekday: 'long' }) }}</th><td>{{ day.strength }}</td><td>{{ day.cardio }}</td></tr></tbody>
    </table>
  </details>
</template>
