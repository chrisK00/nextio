# Build Verification Before Push

Before completing any task that involves committing or pushing code, always verify the app builds without errors.

## Frontend (React / TypeScript)

Run from the workspace root:

```
npx tsc --noEmit
```

A clean exit (exit code 0, no output) is required. Fix every reported error before proceeding.

## Backend (.NET)

Run from the solution or project directory:

```
dotnet build
```

A `Build succeeded` result with 0 errors is required. Fix every error before proceeding.

## Rules

- Never push or instruct the user to push while there are build errors.
- If a build error is introduced during the task, fix it immediately — do not leave it for a follow-up.
- After fixing an error, re-run the relevant build check to confirm it passes before finishing.
