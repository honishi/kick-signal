import { KickApi } from "../domain/infra-interface/kick-api";
import {
  AccessBlockedError,
  MissingSessionTokenError,
  NetworkError,
  UnauthorizedError,
} from "../domain/model/error";
import { KickChannel, KickChannels } from "../domain/model/kick-channel";
import { KickChannelResponse } from "./model/kick-channel-response";

const API_BASE_URL = "https://kick.com";
const GET_FOLLOWING_CHANNELS_API_URL = `${API_BASE_URL}/api/v2/channels/followed`;
const SESSION_COOKIE_URL = `${API_BASE_URL}/`;
const SESSION_COOKIE_NAME = "session_token";

export class KickApiImpl implements KickApi {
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

  private async fetchKick(url: string): Promise<Response> {
    const headers = await this.makeRequestHeader();
    let response: Response;
    try {
      response = await fetch(url.toString(), { headers, redirect: "error" });
    } catch (e) {
      throw new NetworkError(`fetch failed: ${e}`);
    }
    if (response.status === 401) {
      await this.logErrorDiagnostics(response);
      throw new UnauthorizedError(`API auth error: ${response.status}`);
    }
    if (response.status === 403) {
      await this.logErrorDiagnostics(response);
      throw new AccessBlockedError(`API access blocked: ${response.status}`);
    }
    if (!response.ok) {
      await this.logErrorDiagnostics(response);
      throw new Error(`API error: ${response.status}`);
    }
    return response;
  }

  // Log metadata that helps distinguish auth failures from WAF blocks and
  // response-shape changes. Never log tokens or cookie values here.
  private async logErrorDiagnostics(response: Response): Promise<void> {
    try {
      const bodyPreview = (await response.clone().text()).slice(0, 200);
      console.error("Kick API request failed", {
        status: response.status,
        url: response.url,
        redirected: response.redirected,
        contentType: response.headers.get("content-type"),
        server: response.headers.get("server"),
        cfRay: response.headers.get("cf-ray"),
        bodyPreview,
      });
    } catch {
      console.error("Kick API request failed", { status: response.status });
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
      await this.logMissingCookieDiagnostics();
      // The API rejects requests without a Bearer token, so fail fast with a
      // clear reason instead of sending an unauthenticated request.
      throw new MissingSessionTokenError("session_token cookie not found");
    }
    if (sessionTokenCookies.length > 1) {
      this.logDuplicateCookieDiagnostics(sessionTokenCookies);
    }
    // When duplicates exist (e.g. host-only and domain-scoped cookies), prefer
    // the one expiring furthest in the future, which is most likely the one
    // issued by the most recent login.
    const latestCookie = sessionTokenCookies.reduce((latest, cookie) =>
      (cookie.expirationDate ?? 0) > (latest.expirationDate ?? 0) ? cookie : latest,
    );
    const decodedValue = decodeURIComponent(latestCookie.value);
    return {
      Authorization: "Bearer " + decodedValue,
    };
  }

  private async logMissingCookieDiagnostics(): Promise<void> {
    try {
      const stores = await chrome.cookies.getAllCookieStores();
      console.error("Kick session_token cookie not found", {
        url: SESSION_COOKIE_URL,
        cookieStores: stores.map((store) => ({ id: store.id, tabCount: store.tabIds.length })),
      });
    } catch (e) {
      console.error("Kick session_token cookie not found (store diagnostics unavailable)", e);
    }
  }

  // Log cookie attributes only; never log cookie values.
  private logDuplicateCookieDiagnostics(cookies: chrome.cookies.Cookie[]): void {
    console.warn(
      "Multiple Kick session_token cookies found",
      cookies.map((cookie) => ({
        domain: cookie.domain,
        path: cookie.path,
        storeId: cookie.storeId,
        session: cookie.session,
        expirationDate: cookie.expirationDate,
        partitionKey: (cookie as { partitionKey?: unknown }).partitionKey ?? null,
        valueLength: cookie.value.length,
      })),
    );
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
