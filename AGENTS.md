# AGENTS.md

Guidance for autonomous agents collaborating on the Kick Signal repository. Use this document as a high-level map of the codebase, workflows, and conventions.

## Language Conventions

- Write documentation, code comments, commit messages, and in-repo artifacts **in English**.
- Conduct conversations between agents and human users **in Japanese** (日本語).

## Project Summary

- Chrome extension (Manifest V3) that monitors followed Kick.com channels and notifies or auto-opens when a stream goes live.
- Built with TypeScript and React, structured with clean architecture principles and dependency injection via tsyringe.
- Bundled with Webpack; localized assets reside under `public/` and are emitted alongside compiled scripts.

## Directory Map

- `src/domain/`  
  Contains core business rules: use cases (`usecase/`), domain models (`model/`), and abstractions for infrastructure (`infra-interface/`).
- `src/infra/`  
  Concrete adapters for Chrome APIs and Kick API. `browser-api.ts` manages storage, notifications, offscreen documents, and audio. `kick-api.ts` talks to Kick's API endpoints.
- `src/entry/`  
  Entry points for each runtime: background service worker, content script, popup, options page, and offscreen document.
- `src/view/`  
  Static HTML templates (`html/`), CSS (`css/`), and view-specific resources consumed by the entries.
- `src/di/`  
  Dependency injection registration; `register.ts` wires tokens to implementations.
- `public/`  
  Manifest, localized strings (`_locales/`), icons, and other static assets copied as-is into the build output.
- `webpack/`  
  Shared/development/production configurations that define entry bundles and loaders.
- `test/`  
  Jest unit tests (ts-jest).

## Key Flows

- **Background (`src/entry/background.ts`)**  
  Bootstraps the DI container, resolves `BackgroundImpl`, and executes polling every minute. Updates action badges, fires notifications, opens tabs, and plays sounds when new live streams appear. Maintains a keep-alive offscreen document.
- **Kick API (`src/infra/kick-api.ts`)**  
  Fetches `/api/v2/channels/followed`, paginates up to a capped limit, attaches the `session_token` cookie as an authorization header, and filters live channels into domain models.
- **Browser API Wrapper (`src/infra/browser-api.ts`)**  
  Wraps chrome APIs: local storage for feature flags, volume, suspension state, auto-open targets, auto-unmute, etc. Handles notification creation, tab operations, offscreen document lifecycle, and sound triggers.
- **Content Use Case (`src/domain/usecase/content.ts` + `src/entry/content.ts`)**  
  Injected into Kick pages to read/write auto-unmute preferences via the Browser API.
- **Popup & Options UI**  
  `src/entry/popup.tsx` and `src/entry/option.tsx` render React components under `src/entry/component/`, relying on templates in `src/view/html/` and styles in `src/view/css/`.
- **Dependency Injection (`src/di/register.ts`)**  
  Binds tokens to concrete classes. Swap implementations during tests by reconfiguring the container.

## Chrome Extension Notes

- Manifest V3 service worker background script with permissions for action badges, notifications, cookies, storage, and host access to Kick.com.
- Keep-alive handled by an offscreen document (`public/html/offscreen.html`); removing it breaks periodic polling.
- Localization provided for English and Japanese (`public/_locales/en` and `public/_locales/ja`). Update both when adding new strings.

## Development Workflow

```bash
# Production build
npm run build-prod

# Watch-mode development build
npm run build-dev

# Unit tests
npm test

# Lint & format
npm run lint-fix

# Prettier and single-run dev build
npm run prettier && npm run build-dev-once
```

- After any code changes and before distributing a build, always execute `npm run prettier && npm run build-dev-once` to ensure formatting and a clean one-time development bundle.
- Builds emit artifacts to `dist/`; load the unpacked extension in Chrome for manual verification.
- Jest (ts-jest) targets domain logic and utility modules. Add or update tests alongside new behaviors.

## Coding Guidelines

- Maintain the direction of dependencies: domain → infra abstractions, not vice versa.
- Use `@injectable()` and `@inject(InjectTokens.X)` consistently when adding new classes to the DI graph.
- Preserve diagnostic logging (`console.log`) in background flows unless a more robust observability mechanism replaces it.
- React components should remain functional components with focused state; interact with chrome APIs via the Browser API wrapper rather than direct calls.
- Persist configuration through `BrowserApiImpl`; follow existing key naming conventions when adding new settings.

## Additional Tips

- If Kick API responses change, update the corresponding DTOs under `src/infra/model/` and adjust domain mapping logic.
- Handle async chrome API errors gracefully; surface user-facing feedback via notifications or badges where appropriate.
- Review `CLAUDE.md` for human-operator commands and complementary context.
