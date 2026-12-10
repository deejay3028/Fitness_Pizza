// Validates form data, parses numeric inputs, and converts displayed measurements while preserving stored precision.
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

// Keep the stored precision when the user submits the displayed, rounded value unchanged.
export function measurement(
  value: unknown,
  original: number | undefined,
  toDisplayUnit: (amount: number) => number,
  toStorageUnit: (amount: number) => number
) {
  const amount = quantity(value)
  if (original !== undefined && amount === inputAmount(toDisplayUnit(original))) return original
  return toStorageUnit(amount)
}

export const inputAmount = (value: number) => Number(value.toFixed(6))
