# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Common Commands

- **Build for production**: `npm run build-prod`
- **Build for development with watch**: `npm run build-dev`
- **Build for development (one-time)**: `npm run build-dev-once`
- **Clean build artifacts**: `npm run clean`
- **Run tests**: `npm test`
- **Lint and format code**: `npm run lint-fix`
- **Format code only**: `npm run prettier`

## Architecture Overview

This is a Chrome browser extension called "Kick Signal" (v2.0.0) that notifies users when their favorite Kick streamers go live. The project uses:

- **Dependency Injection**: TSyringe container for managing dependencies
- **Clean Architecture**: Domain-driven design with clear separation of concerns
- **React 19 + TypeScript**: UI components built with React and TypeScript
- **Tailwind CSS v4**: Utility-first CSS framework with PostCSS
- **Webpack**: Module bundling with separate dev/prod configurations
- **Jest + ts-jest**: Unit testing framework

### Key Directories

- `src/domain/`: Core business logic and interfaces
  - `usecase/`: Application use cases (background, content, option, popup)
  - `model/`: Domain models and entities (kick-channel, sound-type, custom-sound, error)
  - `infra-interface/`: Abstractions for external dependencies (browser-api, kick-api)
- `src/infra/`: Infrastructure implementations
  - `browser-api.ts`: Chrome extension APIs wrapper (storage, notifications, tabs, audio)
  - `kick-api.ts`: Kick.com API client
  - `chrome_message/`: Chrome runtime messaging type definitions
  - `model/`: External API response DTOs
- `src/entry/`: Entry points for different extension contexts
  - `background.ts`: Service worker entry point
  - `content.ts`: Content script entry point
  - `popup.tsx`: Popup UI entry point
  - `option.tsx`: Options page entry point
  - `offscreen.ts`: Offscreen document entry point
  - `component/`: React UI components (FollowingChannels, Channel)
- `src/view/`: View resources
  - `html/`: HTML templates (popup.html, option.html, offscreen.html)
  - `css/`: Stylesheets
- `src/di/`: Dependency injection configuration
  - `inject-tokens.ts`: DI token definitions
  - `register.ts`: Container registration
- `test/`: Jest unit tests
- `public/`: Static assets
  - `manifest.json`: Chrome extension manifest (v3)
  - `_locales/`: i18n message files (en, ja)
  - `icons/`: Extension icons
  - `images/`: UI images
  - `sounds/`: Default notification sounds
  - `rules.json`: Declarative Net Request rules

### Extension Components

- **Background script**: Service worker that handles:
  - Periodic polling of Kick API (every 60 seconds)
  - New live stream detection
  - Badge updates (live channel count)
  - Notification triggering
  - Auto-open tab functionality
  - Sound playback via offscreen document
  - Suspend/resume state management

- **Content script**: Injected into Kick.com pages for:
  - DOM interaction
  - Auto-unmute functionality

- **Popup**: Extension popup UI showing:
  - List of followed live channels
  - Channel cards with thumbnails and metadata
  - Suspend toggle functionality

- **Options page**: Extension settings including:
  - Reset suspend state on restart
  - Auto-unmute toggle
  - Show notifications toggle
  - Sound volume control (0-100%)
  - **Custom notification sounds** (main/sub, up to 1MB per file)

- **Offscreen document**: Maintains service worker lifecycle and:
  - Keep-alive functionality
  - Audio playback (supports both default and custom sound files)
  - Handles sound volume control

### Key Features

1. **Live Stream Monitoring**: Polls Kick API to detect when followed channels go live
2. **Notifications**: Browser notifications with channel info when streams start
3. **Auto-open**: Automatically opens tabs for specified channels when they go live
4. **Custom Sounds**: Users can upload custom audio files (1MB limit) for main/sub notifications
5. **Suspend/Resume**: Temporarily pause all auto-open functionality
6. **Duplicate Tab Guard**: Prevents opening duplicate tabs for the same channel
7. **Auto-unmute**: Automatically unmutes Kick streams when opened
8. **Badge Display**: Shows count of currently live followed channels

### Technical Notes

- Uses Chrome's Manifest V3 with permissions: storage, offscreen, notifications, declarativeNetRequestWithHostAccess, cookies
- Host permissions: `https://kick.com/*`
- Custom sounds stored as Base64-encoded data URLs in Chrome Storage Local (max ~10MB total)
- Offscreen document required for audio playback in service worker context
- Kick API authentication via `session_token` cookie
- i18n support for English and Japanese locales