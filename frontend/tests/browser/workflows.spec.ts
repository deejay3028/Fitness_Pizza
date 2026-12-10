// Exercises workout logging, routine drafts, and saved measurement preferences through the browser.
import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import type { Preferences } from '../../../shared/model'

async function dismissGoalNotifications(page: Page) {
  await expect(page).toHaveURL(/\/history$/)
  const dismiss = page.getByRole('button', { name: /^Dismiss goal (celebration|progress)$/ })
  // A save can open a completion dialog followed by a separate progress dialog.
  for (let index = 0; index < 2 && await dismiss.isVisible(); index++) {
    await dismiss.click()
  }
}

test('logs cardio through the UI and finds the saved workout after reload', async ({ page }) => {
  const name = 'Browser run ' + randomUUID().slice(0, 8)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Weekly activity' })).toBeVisible()
  await page.getByRole('link', { name: 'Start a workout' }).click()
  await page.getByRole('link', { name: 'Log cardio' }).click()
  await page.getByLabel('Workout name').fill(name)
  await page.getByLabel('Distance (mi)').fill('3')
  await page.getByLabel('Duration (minutes)').fill('24')
  await expect(page.getByLabel('Average pace')).toHaveValue('8:00 / mi')
  await page.getByRole('button', { name: 'Save workout' }).click()
  await dismissGoalNotifications(page)

  await expect(page.getByRole('heading', { name: 'Workout history' })).toBeVisible()
  await page.reload()
  const workout = page.getByRole('link', { name: 'View ' + name })
  await expect(workout).toBeVisible()
  await page.getByLabel('Activity category').selectOption('strength')
  await expect(workout).toHaveCount(0)
  await page.getByLabel('Activity category').selectOption('cardio')
  await workout.click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
  await expect(page.getByText('8:00 / mi')).toBeVisible()
})

test('starts a strength workout from a routine and keeps the saved template', async ({ page }) => {
  const name = 'Browser strength ' + randomUUID().slice(0, 8)
  await page.goto('/routines')
  const routine = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'Upper Body Strength', exact: true })
  })
  await routine.getByRole('link', { name: 'Start' }).click()
  await expect(page.getByLabel('Exercise name').first()).toHaveValue('Bench Press')
  const firstWeight = page.getByLabel('Weight (lb)').first()
  const originalWeight = await firstWeight.inputValue()
  await firstWeight.fill('140')
  await page.getByLabel('Workout name').fill(name)
  await page.getByRole('button', { name: 'Save workout' }).click()
  await dismissGoalNotifications(page)
  await page.getByRole('link', { name: 'View ' + name }).click()
  await expect(page.getByRole('cell', { name: '140', exact: true })).toBeVisible()

  await page.goto('/routines')
  await routine.getByRole('link', { name: 'Start' }).click()
  await expect(page.getByLabel('Weight (lb)').first()).toHaveValue(originalWeight)
})

test('saved unit preferences carry across pages and browser sessions', async ({ page, browser, request, baseURL }) => {
  const endpoint = '/api/preferences/demo'
  const original = await request.get(endpoint)
  expect(original.ok()).toBe(true)
  const preferences = await original.json() as Preferences

  try {
    await page.goto('/settings')
    await page.getByLabel('Distance units').selectOption('km')
    await page.getByRole('button', { name: 'Save preferences' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Preferences saved.' })).toBeVisible()

    const freshPage = await browser.newPage({ baseURL })
    try {
      await freshPage.goto('/history')
      await freshPage.getByRole('link', { name: 'View Riverside Ride', exact: true }).click()
      await expect(freshPage.getByText('17.6 km', { exact: true })).toBeVisible()
    } finally {
      await freshPage.close()
    }
  } finally {
    const restored = await request.put(endpoint, { data: preferences })
    expect(restored.ok()).toBe(true)
  }
})
