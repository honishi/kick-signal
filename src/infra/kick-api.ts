import { KickApi } from "../domain/infra-interface/kick-api";
import {
  AccessBlockedError,
  ApiError,
  ErrorDiagnostics,
  MissingSessionTokenError,
  NetworkError,
  UnauthorizedError,
} from "../domain/model/error";
import { KickChannel, KickChannels } from "../domain/model/kick-channel";
import { Livestream } from "../domain/model/livestream";
import { KickChannelResponse } from "./model/kick-channel-response";
import { KickLivestreamResponse } from "./model/kick-livestream-response";

const API_BASE_URL = "https://kick.com";
const GET_FOLLOWING_CHANNELS_API_URL = `${API_BASE_URL}/api/v2/channels/followed`;
const SESSION_COOKIE_URL = `${API_BASE_URL}/`;
const SESSION_COOKIE_NAME = "session_token";

export class KickApiImpl implements KickApi {
  // Attributes of the cookie used for the last request; attached to error
  // diagnostics so auth failures can be traced back to the cookie in use.
  private lastSessionCookieDiagnostics?: ErrorDiagnostics;

  async getLiveChannels(): Promise<KickChannel[]> {
    const channels: KickChannel[] = [];
    let nextCursor: number | null = null;
    const MAX_PAGES = 10;
    let page = 0;
    do {
      const url = new URL(GET_FOLLOWING_CHANNELS_API_URL);
      if (nextCursor) {
        url.searchParams.append("cursor", nextCursor.toString());
      }
      const response = await this.fetchKick(url.toString());
      const json = await response.json();
      channels.push(
        ...json.channels
          .map((channel: KickChannelResponse) => this.toDomainChannel(channel))
          .filter((channel: KickChannel) => channel.isLive),
      );
      const hasOfflineChannels = json.channels.some(
        (channel: KickChannelResponse) => !channel.is_live,
      );
      if (hasOfflineChannels) {
        // If offline channels are detected, we can safely exit the loop as no online channels will appear after this point.
        break;
      }
      nextCursor = json.nextCursor;
      page++;
    } while (nextCursor && page < MAX_PAGES);
    return channels;
  }

  async getFollowingChannels(offset: number): Promise<KickChannels> {
    const url = new URL(GET_FOLLOWING_CHANNELS_API_URL);
    if (offset > 0) {
      url.searchParams.append("cursor", offset.toString());
    }
    const response = await this.fetchKick(url.toString());
    const json = await response.json();
    return {
      next: json.nextCursor,
      channels: json.channels.map((channel: KickChannelResponse) => this.toDomainChannel(channel)),
    };
  }

  async getLivestream(channelSlug: string): Promise<Livestream | undefined> {
    const url = `${API_BASE_URL}/api/v2/channels/${encodeURIComponent(channelSlug)}/livestream`;
    const response = await this.fetchKick(url);
    const json: KickLivestreamResponse = await response.json();
    if (!json.data) {
      return undefined;
    }
    const thumbnail = json.data.thumbnail;
    const createdAt = json.data.created_at ? new Date(json.data.created_at) : undefined;
    return {
      thumbnail: thumbnail?.src
        ? { src: thumbnail.src, srcset: thumbnail.srcset ?? null }
        : undefined,
      startedAt: createdAt && !isNaN(createdAt.getTime()) ? createdAt : undefined,
    };
  }

  private async fetchKick(url: string): Promise<Response> {
    const headers = await this.makeRequestHeader();
    let response: Response;
    try {
      response = await fetch(url.toString(), { headers, redirect: "error" });
    } catch (e) {
      throw new NetworkError(`fetch failed: ${e}`, { cause: String(e) });
    }
    if (!response.ok) {
      const diagnostics = await this.collectResponseDiagnostics(response);
      console.log("Kick API request failed", diagnostics);
      if (response.status === 401) {
        throw new UnauthorizedError(`API auth error: ${response.status}`, diagnostics);
      }
      if (response.status === 403) {
        throw new AccessBlockedError(`API access blocked: ${response.status}`, diagnostics);
      }
      throw new ApiError(`API error: ${response.status}`, diagnostics);
    }
    return response;
  }

  // Collect metadata that helps distinguish auth failures from WAF blocks and
  // response-shape changes. Never include tokens or cookie values here.
  private async collectResponseDiagnostics(response: Response): Promise<ErrorDiagnostics> {
    const base: ErrorDiagnostics = {
      status: response.status,
      sessionCookie: this.lastSessionCookieDiagnostics ?? null,
    };
    try {
      const bodyPreview = (await response.clone().text()).slice(0, 200);
      return {
        ...base,
        url: response.url,
        redirected: response.redirected,
        contentType: response.headers.get("content-type"),
        server: response.headers.get("server"),
        cfRay: response.headers.get("cf-ray"),
        bodyPreview,
      };
    } catch {
      return base;
    }
  }

  private async makeRequestHeader(): Promise<Record<string, string>> {
    // Query by URL instead of domain so only cookies actually applicable to the
    // API endpoint are returned (correct domain/path matching, and subdomain
    // cookies outside our host permission are excluded from the start).
    const sessionTokenCookies = await chrome.cookies.getAll({
      url: SESSION_COOKIE_URL,
      name: SESSION_COOKIE_NAME,
    });
    if (sessionTokenCookies.length === 0) {
      const diagnostics = await this.collectMissingCookieDiagnostics();
      console.log("Kick session_token cookie not found", diagnostics);
      // The API rejects requests without a Bearer token, so fail fast with a
      // clear reason instead of sending an unauthenticated request.
      throw new MissingSessionTokenError("session_token cookie not found", diagnostics);
    }
    if (sessionTokenCookies.length > 1) {
      console.log(
        "Multiple Kick session_token cookies found",
        sessionTokenCookies.map((cookie) => this.toCookieDiagnostics(cookie)),
      );
    }
    // When duplicates exist (e.g. host-only and domain-scoped cookies), prefer
    // the one expiring furthest in the future, which is most likely the one
    // issued by the most recent login.
    const latestCookie = sessionTokenCookies.reduce((latest, cookie) =>
      (cookie.expirationDate ?? 0) > (latest.expirationDate ?? 0) ? cookie : latest,
    );
    const cookieDiagnostics: ErrorDiagnostics = {
      ...this.toCookieDiagnostics(latestCookie),
      candidateCount: sessionTokenCookies.length,
    };
    if (sessionTokenCookies.length > 1) {
      cookieDiagnostics.candidates = sessionTokenCookies.map((cookie) =>
        this.toCookieDiagnostics(cookie),
      );
    }
    this.lastSessionCookieDiagnostics = cookieDiagnostics;
    const decodedValue = decodeURIComponent(latestCookie.value);
    return {
      Authorization: "Bearer " + decodedValue,
    };
  }

  private async collectMissingCookieDiagnostics(): Promise<ErrorDiagnostics> {
    try {
      const stores = await chrome.cookies.getAllCookieStores();
      return {
        url: SESSION_COOKIE_URL,
        cookieStores: stores.map((store) => ({ id: store.id, tabCount: store.tabIds.length })),
      };
    } catch (e) {
      return { url: SESSION_COOKIE_URL, cookieStoresError: String(e) };
    }
  }

  // Cookie attributes only; never the cookie value.
  private toCookieDiagnostics(cookie: chrome.cookies.Cookie): ErrorDiagnostics {
    return {
      domain: cookie.domain,
      path: cookie.path,
      storeId: cookie.storeId,
      session: cookie.session,
      expirationDate: cookie.expirationDate,
      partitionKey: (cookie as { partitionKey?: unknown }).partitionKey ?? null,
      valueLength: cookie.value.length,
    };
  }

  private toDomainChannel(channel: KickChannelResponse): KickChannel {
    return {
      isLive: channel.is_live,
      profilePicture: channel.profile_picture,
      channelSlug: channel.channel_slug,
      viewerCount: channel.viewer_count,
      categoryName: channel.category_name,
      userUsername: channel.user_username,
      sessionTitle: channel.session_title,
    };
  }
}
