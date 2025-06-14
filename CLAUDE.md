# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Common Commands

- **Build for production**: `npm run build-prod`
- **Build for development with watch**: `npm run build-dev`
- **Clean build artifacts**: `npm run clean`
- **Run tests**: `npm test`
- **Lint and format code**: `npm run lint-fix`

## Architecture Overview

This is a Chrome browser extension called "Kick Signal" that notifies users when their favorite Kick streamers go live. The project uses:

- **Dependency Injection**: TSyringe container for managing dependencies
- **Clean Architecture**: Domain-driven design with clear separation of concerns
- **React + TypeScript**: UI components built with React and TypeScript
- **Webpack**: Module bundling with separate dev/prod configurations

### Key Directories

- `src/domain/`: Core business logic and interfaces
  - `usecase/`: Application use cases (background, content, option, popup)
  - `model/`: Domain models and entities
  - `infra-interface/`: Abstractions for external dependencies
- `src/infra/`: Infrastructure implementations (browser APIs, Kick API)
- `src/entry/`: Entry points for different extension contexts
- `src/di/`: Dependency injection configuration
- `test/`: Jest unit tests

### Extension Components

- **Background script**: Service worker that handles notifications and API polling
- **Content script**: Injected into Kick.com pages for DOM interaction
- **Popup**: Extension popup UI
- **Options page**: Extension settings page
- **Offscreen document**: Used for keep-alive functionality

The extension uses Chrome's Manifest V3 with permissions for storage, notifications, and Kick.com host access.