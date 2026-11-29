# Project: Nextio — TV Show Tracker

## Target Device
This app is used exclusively on Android mobile phones, primarily **Google Pixel 9** devices. It is **not** used on desktop or tablet. All UI decisions must be made with a small touchscreen in mind: tap targets, font sizes, spacing, scroll behavior, and layout must all be optimized for one-handed phone use.

## Product Overview
A TV show tracking app with four main pages:
- **Unwatched** — episodes that have aired but the user hasn't marked as watched
- **Upcoming** — episodes with a future air date
- **My Shows** — the user's full watchlist
- **Search** — find and add new shows via TMDb

## Core Principles
- **Mobile-first, phone-only.** No desktop layout concerns. Design for the Pixel 9 screen.
- **Pragmatic engineering.** Clean, readable code. No over-engineering, no unnecessary abstractions.
- **Minimal disruption.** Modify as little as possible. Keep existing features intact.

## Frontend (React + TypeScript)
- Functional components with explicit TypeScript interfaces. No `any`.
- State via standard React hooks (`useState`, `useEffect`, `useContext`). No Redux/Zustand.
- Data fetching with native `fetch` or Axios using `async/await`. No `.then()` chains.
- CSS Modules for styling.

## Backend (.NET C#)
- Clean ASP.NET Core Web API: Controllers → Services → Repository.
- EF Core, code-first with proper migrations.
- Standard REST conventions with explicit HTTP status codes.
- Always map to DTOs — never expose raw entities.
- Organize by domain (`Features/Shows`, `Features/Watchlist`), not by technical layer. Use file-scoped namespaces.

## Code Style
- Never one-line `if` statements — always use braces.
- Self-documenting names over comments.
- Wrap API calls and DB transactions in `try/catch`. Fail gracefully.
