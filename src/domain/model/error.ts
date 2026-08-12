// Metadata attached to API-layer errors, safe to show in the UI and copy for
// support purposes. Must never contain tokens or cookie values.
export type ErrorDiagnostics = Record<string, unknown>;

export class KickApiError extends Error {
  constructor(
    message: string,
    readonly diagnostics: ErrorDiagnostics = {},
  ) {
    super(message);
    this.name = "KickApiError";
  }
}

// The session_token cookie was not found, so no authenticated request can be made.
export class MissingSessionTokenError extends KickApiError {
  constructor(message: string, diagnostics: ErrorDiagnostics = {}) {
    super(message, diagnostics);
    this.name = "MissingSessionTokenError";
  }
}

// The API rejected the credentials (HTTP 401).
export class UnauthorizedError extends KickApiError {
  constructor(message: string, diagnostics: ErrorDiagnostics = {}) {
    super(message, diagnostics);
    this.name = "UnauthorizedError";
  }
}

// The API blocked the request (HTTP 403), e.g. by a WAF; re-login is unlikely to help.
export class AccessBlockedError extends KickApiError {
  constructor(message: string, diagnostics: ErrorDiagnostics = {}) {
    super(message, diagnostics);
    this.name = "AccessBlockedError";
  }
}

// The API returned an unexpected non-2xx status.
export class ApiError extends KickApiError {
  constructor(message: string, diagnostics: ErrorDiagnostics = {}) {
    super(message, diagnostics);
    this.name = "ApiError";
  }
}

// The request itself failed (offline, DNS failure, unexpected redirect, etc.).
export class NetworkError extends KickApiError {
  constructor(message: string, diagnostics: ErrorDiagnostics = {}) {
    super(message, diagnostics);
    this.name = "NetworkError";
  }
}
