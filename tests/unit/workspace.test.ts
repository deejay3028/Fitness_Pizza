// @vitest-environment jsdom
// Tests Vue workflows with a mocked API and exercises the request and form helpers.
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory } from 'vue-router'
import { defaultPreferences, preferencesSchema, type Cardio, type Routine, type Strength } from '../../shared/model'
import { localDate } from '../../shared/metrics'
import App from '../../frontend/src/App.vue'
import { check, inputAmount, measurement, quantity } from '../../frontend/src/forms'
import { makeRouter } from '../../frontend/src/router'
import { request } from '../../frontend/src/api'

vi.mock('chart.js', () => ({
  Chart: class {
    static register() {}
    destroy() {}
  },
  BarController: {}, BarElement: {}, CategoryScale: {}, LinearScale: {}, Tooltip: {}
}))

const date = localDate()
const strength: Strength = { kind: 'strength', date, name: 'Push Day', exercises: [
  { name: 'Bench Press', sets: [{ reps: 7, weight: 55, rpe: 8 }, { reps: 6, weight: 60 }] }
] }
const cardio: Cardio = { kind: 'cardio', date, name: 'Evening Run', activity: 'running', intensity: 'moderate',
  distance: 4.828032, duration: 30, notes: 'Park loop' }
const routine: Routine = { name: 'Upper Body', exercises: [
  { name: 'Bench Press', sets: 2, reps: 8, weight: 55 }, { name: 'Row', sets: 1, reps: 10 }
] }
let wrapper: VueWrapper
let router: ReturnType<typeof makeRouter>
let records: Record<string, Record<string, unknown>[]>
let preferences: typeof defaultPreferences
let failed = false
let sequence = 0

function transport(url: string, init?: RequestInit) {
  const [, resource, id] = url.match(/\/api\/([^/]+)(?:\/([^/]+))?/) ?? []
  const method = init?.method ?? 'GET'
  const input = init?.body ? JSON.parse(String(init.body)) : undefined
  if (failed) return Promise.resolve(Response.json({ message: 'Demo API unavailable' }, { status: 503 }))
  if (resource === 'preferences') {
    if (method === 'PUT') preferences = input
    return Promise.resolve(Response.json(preferences))
  }
  if (method === 'GET') return Promise.resolve(Response.json(records[resource]))
  const data = { ...input, id: id ?? 'new' + ++sequence }
  if (method === 'POST') records[resource].unshift(data)
  else if (method === 'PUT') records[resource] = records[resource].map(record => record.id === id ? data : record)
  else records[resource] = records[resource].filter(record => record.id !== id)
  return Promise.resolve(Response.json(data))
}

beforeEach(() => {
  failed = false
  sequence = 0
  preferences = { ...defaultPreferences }
  records = {
    workouts: [{ ...strength, id: 's' }, { ...cardio, id: 'c' }],
    routines: [{ ...routine, id: 'r' }],
    goals: [
      { id: 'g', name: 'Three sessions', kind: 'weekly', target: 3 },
      { id: 'd', name: 'Running goal', kind: 'distance', activity: 'running', target: 10, start: date, end: date },
      { id: 'l', name: 'Bench goal', kind: 'lift', exercise: 'Bench Press', target: 70, end: date }
    ],
    exercises: [{ id: 'e', name: 'Bench Press' }]
  }
  vi.stubGlobal('fetch', vi.fn(transport))
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  router = makeRouter(createMemoryHistory())
})
afterEach(() => {
  wrapper?.unmount()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function open(path: string) {
  await router.push(path)
  await router.isReady()
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [createPinia(), router] } })
  // jsdom does not implement the native modal dialog methods.
  const dialog = wrapper.get<HTMLDialogElement>('dialog.celebration-dialog').element
  dialog.showModal = () => dialog.setAttribute('open', '')
  dialog.close = () => dialog.removeAttribute('open')
  await flushPromises()
}
async function navigate(path: string) {
  await router.push(path)
  await flushPromises()
}
function field(label: string, index = 0) {
  const labels = wrapper.findAll('label').filter(item => item.text().startsWith(label))
  return labels[index].get('input, select, textarea')
}
function button(label: string) {
  return wrapper.findAll('button').find(item => item.text() === label)!
}
async function submit() {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

describe('Fitness Pizza views', () => {
  it('renders dashboard metrics, handles the mobile menu, and opens workout categories', async () => {
    await open('/')
    expect(wrapper.get('h1').text()).toContain('Demo Athlete')
    expect(wrapper.text()).toContain('Push Day')
    expect(wrapper.text()).toContain('67%')
    expect(wrapper.findAll('.stat-value').map(item => item.text())).toEqual(['2', '3 mi', '1'])
    const menu = wrapper.get('[aria-label="Open navigation"]')
    await menu.trigger('click')
    expect(menu.attributes('aria-expanded')).toBe('true')
    await menu.trigger('keydown', { key: 'Escape' })
    expect(menu.attributes('aria-expanded')).toBe('false')
    await menu.trigger('click')
    await navigate('/log')
    expect(wrapper.get('[aria-current="page"]').text()).toBe('Log Workout')
    expect(wrapper.text()).toContain('Sports practice')
    expect(wrapper.text()).toContain('Coming soon')
    expect(menu.attributes('aria-expanded')).toBe('false')
    await navigate('/unknown')
    expect(router.currentRoute.value.path).toBe('/')
  })

  it('filters history with inclusive ranges and supports confirmed deletion', async () => {
    await open('/history')
    await field('Activity category').setValue('cardio')
    expect(wrapper.text()).toContain('Evening Run')
    expect(wrapper.text()).not.toContain('Push Day')
    await field('From').setValue('2099-06-01')
    expect(wrapper.text()).toContain('No workouts match')
    await field('To').setValue(date)
    expect(wrapper.text()).toContain('The end date')
    await button('Clear filters').trigger('click')
    expect(wrapper.text()).toContain('Push Day')
    await navigate('/history/c')
    expect(wrapper.text()).toContain('10:00 / mi')
    expect(wrapper.text()).toContain('Park loop')
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    await button('Delete').trigger('click')
    expect(records.workouts).toHaveLength(2)
    await button('Delete').trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/history')
    expect(wrapper.text()).toContain('Record deleted')
    await wrapper.get('[aria-label="Dismiss message"]').trigger('click')
    expect(wrapper.text()).not.toContain('Record deleted')
    await navigate('/history/s')
    expect(wrapper.text()).toContain('Bench Press')
    expect(wrapper.get('tbody tr td').text()).toBe('121')
    await navigate('/history/missing')
    expect(wrapper.text()).toContain('Workout not found')
  })

  it('validates strength sets and saves a modified routine draft without changing its template', async () => {
    await open('/log/strength?routine=r')
    expect(field('Workout name').element).toHaveProperty('value', routine.name)
    expect(wrapper.text()).toContain('Previous session')
    expect(field('Weight', 0).element).toHaveProperty('value', '121')
    expect(wrapper.text()).toContain('121 lb')
    await button('Add set').trigger('click')
    await wrapper.get('[aria-label="Remove set 3"]').trigger('click')
    await button('Add exercise').trigger('click')
    await wrapper.get('[aria-label="Remove exercise 3"]').trigger('click')
    await field('Weight', 0).setValue('-1')
    await submit()
    expect(wrapper.get('[role="alert"]').text()).toContain('weight')
    await field('Weight', 0).setValue('132')
    await field('RPE', 0).setValue('7.5')
    await field('RPE', 0).setValue('')
    await submit()
    expect(router.currentRoute.value.path).toBe('/history')
    const saved = records.workouts[0] as Strength
    expect(saved.exercises[0].sets[0].weight).toBeCloseTo(59.87419284)
    expect(saved.exercises[0].sets[1].weight).toBe(55)
    expect(records.routines[0]).toMatchObject(routine)
    await navigate('/history/s/edit')
    await field('Workout name').setValue('Updated Strength')
    await submit()
    expect(wrapper.text()).toContain('Updated Strength')
    expect((records.workouts.find(record => record.id === 's') as Strength).exercises).toEqual(strength.exercises)
    await navigate('/history/missing/edit')
    expect(wrapper.text()).toContain('Workout not found')
  })

  it('calculates cardio pace, persists canonical units, and edits a saved activity', async () => {
    await open('/log/cardio')
    const dialog = wrapper.get<HTMLDialogElement>('dialog.celebration-dialog')
    await field('Completion time').setValue('18:30')
    expect(field('Average pace').attributes('readonly')).toBeDefined()
    await field('Activity type').setValue('cycling')
    await field('Distance').setValue('10')
    await field('Duration').setValue('45')
    expect(field('Average pace').element).toHaveProperty('value', '4:30 / mi')
    await field('Perceived intensity').setValue('hard')
    await field('Notes').setValue('Hills')
    await submit()
    expect(records.workouts[0]).toMatchObject({
      name: 'Cycling', kind: 'cardio', activity: 'cycling', time: '18:30', distance: 16.09344, duration: 45, intensity: 'hard', notes: 'Hills'
    })
    expect(wrapper.text()).toContain('Goal complete!')
    expect(dialog.attributes('open')).toBeDefined()
    const toast = dialog.get('[role="status"]')
    expect(toast.text()).toContain('Three sessions')
    expect(toast.text()).toContain('3 workouts completed this week.')
    expect(toast.findAll('.celebration-confetti span')).toHaveLength(20)
    expect(wrapper.find('.notice.success').exists()).toBe(false)
    await wrapper.get('[aria-label="Dismiss goal celebration"]').trigger('click')
    expect(dialog.attributes('open')).toBeUndefined()
    await navigate('/history')
    expect(wrapper.text()).toContain('6:30 PM')
    expect(wrapper.text()).toContain('Time not recorded')
    await navigate('/history/c/edit')
    await field('Duration').setValue('35')
    await submit()
    expect(records.workouts.find(record => record.id === 'c')).toMatchObject({ duration: 35, distance: cardio.distance })
    expect(wrapper.find('.celebration').exists()).toBe(false)
  })

  it('shows the previous and new goal progress after logging a workout', async () => {
    records.goals[0].target = 4
    await open('/log/cardio')
    await field('Activity type').setValue('cycling')
    await field('Distance').setValue('2')
    await field('Duration').setValue('10')
    await submit()

    const dialog = wrapper.get('dialog[open]')
    expect(dialog.text()).toContain('Goal progress')
    expect(dialog.text()).toContain('50% → 75%')
    expect(dialog.get('[role="progressbar"]').attributes('aria-valuenow')).toBe('75')
    expect(dialog.find('.celebration-confetti').exists()).toBe(false)
    await dialog.trigger('cancel')
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
  })

  it('shows completion and progress separately when one workout triggers both', async () => {
    await open('/log/cardio')
    await field('Activity type').setValue('running')
    await field('Distance').setValue('1')
    await field('Duration').setValue('10')
    await submit()

    const dialog = wrapper.get('dialog[open]')
    expect(dialog.text()).toContain('Three sessions')
    expect(dialog.text()).not.toContain('Running goal')
    await dialog.get('[aria-label="Dismiss goal celebration"]').trigger('click')

    expect(dialog.text()).toContain('Goal progress')
    expect(dialog.get('[role="progressbar"]').attributes('aria-label')).toBe('Running goal')
    expect(dialog.find('.celebration-confetti').exists()).toBe(false)
    await dialog.get('[aria-label="Dismiss goal progress"]').trigger('click')
    expect(wrapper.find('dialog[open]').exists()).toBe(false)
  })

  it('creates, reorders, edits, and deletes routines', async () => {
    await open('/routines')
    expect(wrapper.text()).toContain('Upper Body')
    await navigate('/routines/new')
    await field('Routine name').setValue('Two lifts')
    await field('Exercise name').setValue('Press')
    await button('Add exercise').trigger('click')
    await field('Exercise name', 1).setValue('Squat')
    await field('Target weight', 1).setValue('100')
    await wrapper.get('[aria-label="Move exercise 2 up"]').trigger('click')
    await wrapper.get('[aria-label="Move exercise 1 down"]').trigger('click')
    await wrapper.get('[aria-label="Move exercise 2 up"]').trigger('click')
    await submit()
    expect((records.routines[0] as Routine).exercises.map(item => item.name)).toEqual(['Squat', 'Press'])
    await navigate('/routines/r/edit')
    await wrapper.get('[aria-label="Remove exercise 2"]').trigger('click')
    await field('Target weight').setValue('')
    await submit()
    expect((records.routines.find(record => record.id === 'r') as Routine).exercises).toEqual([{ name: 'Bench Press', sets: 2, reps: 8 }])
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    await wrapper.get('[aria-label="Delete Upper Body"]').trigger('click')
    await wrapper.get('[aria-label="Delete Upper Body"]').trigger('click')
    await flushPromises()
    expect(records.routines).toHaveLength(1)
    await navigate('/routines/nope/edit')
    expect(wrapper.text()).toContain('Routine not found')
  })

  it('creates, edits, and deletes goals and persists measurement settings', async () => {
    await open('/goals')
    expect(wrapper.text()).toContain('Three sessions')
    expect(wrapper.text()).toContain('Bench Press')
    await navigate('/goals/new')
    await field('Goal name').setValue('Five workouts')
    await field('Target').setValue('5')
    await submit()
    expect(records.goals[0]).toMatchObject({ kind: 'weekly', target: 5 })
    await navigate('/goals/' + records.goals[0].id + '/edit')
    await field('Goal type').setValue('distance')
    await field('Activity').setValue('cycling')
    await field('Target').setValue('10')
    await submit()
    expect(records.goals[0]).toMatchObject({ kind: 'distance', activity: 'cycling', target: 16.09344 })
    await navigate('/goals/l/edit')
    await field('Target').setValue('200')
    await submit()
    expect(records.goals.find(record => record.id === 'l')).toMatchObject({ kind: 'lift', target: 90.718474 })
    vi.mocked(window.confirm).mockReturnValueOnce(false)
    await wrapper.get('[aria-label="Delete Bench goal"]').trigger('click')
    await wrapper.get('[aria-label="Delete Bench goal"]').trigger('click')
    await flushPromises()
    expect(records.goals).toHaveLength(3)
    await navigate('/goals/missing/edit')
    expect(wrapper.text()).toContain('Goal not found')
    await navigate('/settings')
    await field('Display name').setValue('Test Athlete')
    await field('Weight units').setValue('kg')
    await field('Distance units').setValue('km')
    await submit()
    expect(preferences).toEqual({ name: 'Test Athlete', weight: 'kg', distance: 'km' })
    await navigate('/')
    expect(wrapper.get('h1').text()).toContain('Test Athlete')
    expect(wrapper.text()).toContain('4.83 km')
  })

  it('shows loading, empty, and recoverable connection states', async () => {
    failed = true
    records.workouts = []
    records.routines = []
    records.goals = []
    await open('/')
    expect(wrapper.get('[role="alert"]').text()).toContain('Demo API unavailable')
    failed = false
    await button('Retry').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('No active goals')
    expect(wrapper.text()).toContain('Your workouts will appear')
    for (const [path, message] of [
      ['/routines', 'no saved routines'], ['/goals', 'no goals'], ['/history', 'first recorded workout']
    ]) {
      await navigate(path)
      expect(wrapper.text()).toContain(message)
    }
    await navigate('/settings')
    vi.mocked(fetch).mockRejectedValueOnce(new Error('Save failed'))
    await submit()
    expect(wrapper.get('[role="alert"]').text()).toContain('Save failed')
  })
})

describe('frontend request and form helpers', () => {
  it('handles non-JSON errors and parses validated data', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response('Gateway unavailable', { status: 502 }))
    await expect(request('workouts')).rejects.toThrow('502')
    expect(check(preferencesSchema, { ...defaultPreferences, name: ' Athlete ' }).name).toBe('Athlete')
    expect(() => check(preferencesSchema, { ...defaultPreferences, name: '' })).toThrow('name')
    expect(quantity('')).toBeNaN()
    expect(quantity(3)).toBe(3)
    expect(inputAmount(3.123456789)).toBe(3.123457)
    expect(measurement(2, 1, value => value * 2, value => value / 2)).toBe(1)
    expect(measurement(9, 1, value => value * 2, value => value / 2)).toBe(4.5)
  })
})
