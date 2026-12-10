import { z } from 'zod'

const label = z.string().trim().min(1).max(100)
const date = z.string().date()
const amount = z.number().positive().max(100000)
const weight = z.number().min(0).max(1500)
const reps = z.number().int().min(1).max(1000)
export const activities = ['running', 'walking', 'cycling', 'swimming'] as const
export const intensities = ['easy', 'moderate', 'hard'] as const

export const exerciseSchema = z.object({ name: label })
export const setSchema = z.object({ weight, reps, rpe: z.number().min(1).max(10).optional() })
const workoutBase = {
  date,
  name: label,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a valid completion time').optional()
}
export const workoutSchema = z.discriminatedUnion('kind', [
  z.object({
    ...workoutBase, kind: z.literal('strength'),
    exercises: z.array(z.object({ name: label, sets: z.array(setSchema).min(1).max(30) })).min(1).max(30)
  }),
  z.object({
    ...workoutBase, kind: z.literal('cardio'), activity: z.enum(activities),
    distance: amount, duration: amount, intensity: z.enum(intensities), notes: z.string().max(2000).optional()
  })
])
export const routineSchema = z.object({
  name: label,
  exercises: z.array(z.object({ name: label, sets: z.number().int().min(1).max(30), reps, weight: weight.optional() })).min(1).max(30)
})
export const goalSchema = z.discriminatedUnion('kind', [
  z.object({ name: label, kind: z.literal('weekly'), target: amount.int() }),
  z.object({ name: label, kind: z.literal('distance'), target: amount,
    activity: z.enum(['running', 'cycling']), start: date, end: date }),
  z.object({ name: label, kind: z.literal('lift'), target: weight.positive(), exercise: label, end: date })
]).superRefine((goal, ctx) => {
  if (goal.kind === 'distance' && goal.start > goal.end) {
    ctx.addIssue({ code: 'custom', path: ['end'], message: 'End date must follow the start date' })
  }
})
export const preferencesSchema = z.object({
  weight: z.enum(['kg', 'lb']), distance: z.enum(['km', 'mi']), name: label
})

export type Workout = z.infer<typeof workoutSchema>
export type Strength = Extract<Workout, {kind: 'strength'}>
export type Cardio = Extract<Workout, {kind: 'cardio'}>
export type Routine = z.infer<typeof routineSchema>
export type Goal = z.infer<typeof goalSchema>
export type Preferences = z.infer<typeof preferencesSchema>
export type Saved<T> = T & { id: string }
export type TrackedGoal = Saved<Goal> & { current: number; percent: number }
export const defaultPreferences: Preferences = { name: 'Demo Athlete', weight: 'lb', distance: 'mi' }
