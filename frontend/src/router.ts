// Maps URLs to views and defines navigation section metadata and scroll behavior.
import { createRouter, createWebHistory } from 'vue-router'
import Overview from './views/Overview.vue'
import Activity from './views/Activity.vue'
import WorkoutForm from './views/WorkoutForm.vue'
import Routines from './views/Routines.vue'
import RoutineForm from './views/RoutineForm.vue'
import History from './views/History.vue'
import WorkoutDetail from './views/WorkoutDetail.vue'
import Goals from './views/Goals.vue'
import GoalForm from './views/GoalForm.vue'
import Settings from './views/Settings.vue'

// Section metadata keeps the parent navigation item selected on detail and edit pages.
export const routes = [
  { path: '/', component: Overview, meta: { section: 'Overview' } },
  { path: '/log', component: Activity, meta: { section: 'Log Workout' } },
  { path: '/log/:kind(strength|cardio)', component: WorkoutForm, meta: { section: 'Log Workout' } },
  { path: '/routines', component: Routines, meta: { section: 'Routines' } },
  { path: '/routines/new', component: RoutineForm, meta: { section: 'Routines' } },
  { path: '/routines/:id/edit', component: RoutineForm, meta: { section: 'Routines' } },
  { path: '/history', component: History, meta: { section: 'History' } },
  { path: '/history/:id', component: WorkoutDetail, meta: { section: 'History' } },
  { path: '/history/:id/edit', component: WorkoutForm, meta: { section: 'History' } },
  { path: '/goals', component: Goals, meta: { section: 'Goals' } },
  { path: '/goals/new', component: GoalForm, meta: { section: 'Goals' } },
  { path: '/goals/:id/edit', component: GoalForm, meta: { section: 'Goals' } },
  { path: '/settings', component: Settings, meta: { section: 'Settings' } },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

export function makeRouter(history = createWebHistory()) {
  return createRouter({ history, routes, scrollBehavior: () => ({ top: 0 }) })
}
