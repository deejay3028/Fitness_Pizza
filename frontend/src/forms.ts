import { type ZodType } from 'zod'

export function check<T>(schema: ZodType<T>, value: unknown) {
  const result = schema.safeParse(value)
  if (!result.success) {
    throw new Error(result.error.issues.map(issue => issue.path.filter(part => typeof part !== 'number').join(' ') +
      ' — ' + issue.message).join('. '))
  }
  return result.data
}

export function quantity(value: unknown) {
  return typeof value === 'number' ? value : NaN
}

export function measurement(value: unknown, original: number | undefined, show: (amount: number) => number, store: (amount: number) => number) {
  const amount = quantity(value)
  return original !== undefined && amount === inputAmount(show(original)) ? original : store(amount)
}

export const inputAmount = (value: number) => Number(value.toFixed(6))
