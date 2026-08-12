// The session_token cookie was not found, so no authenticated request can be made.
export class MissingSessionTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MissingSessionTokenError";
  }
}

// The API rejected the credentials (HTTP 401).
export class UnauthorizedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnauthorizedError";
  }
}

// The API blocked the request (HTTP 403), e.g. by a WAF; re-login is unlikely to help.
export class AccessBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccessBlockedError";
  }
}

// The request itself failed (offline, DNS failure, unexpected redirect, etc.).
export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NetworkError";
  }
}
