# Fitness Pizza

Fitness Pizza is a web app for tracking strength and cardio workouts, reusing workout routines, and working toward personal fitness goals. The dashboard shows a weekly activity chart, recent workouts, and active goals.

- **Log workouts.** Record exercises, sets, reps, and weights for strength sessions, or distance, duration, and intensity for cardio. Workout History shows completed sessions by date and time, newest first, with filters for activity type and date range.
- **Save routines.** Build reusable strength templates and start editable workout drafts from them.
- **Track goals.** Set targets for weekly workout count, running or cycling distance, or lifting weight. Logging a workout can show an animated progress update or a completion celebration with confetti.
- **Choose display units.** Switch between pounds and kilograms or miles and kilometers for new and existing records.

The frontend uses Vue 3, TypeScript, Pinia, and Chart.js. A Node.js REST API stores workouts, routines, goals, and preferences in PostgreSQL. The app uses a shared demo profile and includes sample workouts, routines, and goals.

## Tests and coverage

- **Unit tests** in [`tests/unit/`](tests/unit/) cover shared calculations, Vue workflows, and backend behavior.
- **Integration tests** in [`tests/integration/`](tests/integration/) cover the REST API with PostgreSQL and full-stack browser workflows.

Run `npm run coverage` from the project root to generate the HTML report at `coverage/index.html`. In Windows PowerShell, `npm.cmd run coverage` runs the same command.

The latest local report, generated December 9, 2026, recorded **27 passing tests**.

| Statements | Branches | Functions | Lines |
| --- | --- | --- | --- |
| 94.67% | 92.18% | 93.48% | 95.56% |
