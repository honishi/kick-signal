import { KickApi } from "../domain/infra-interface/kick-api";
import {
  AccessBlockedError,
  MissingSessionTokenError,
  NetworkError,
  UnauthorizedError,
} from "../domain/model/error";
import { KickChannel, KickChannels } from "../domain/model/kick-channel";
import {
  ChromeMessageType,
  KickApiFetchRequest,
  KickApiFetchResponse,
} from "./chrome_message/message";
import { fetchKickApiInMainWorld } from "./kick-api-inject";
import {
  isKickHostname,
  KICK_TAB_URL_PATTERNS,
  responseFromProxyResult,
} from "./kick-content-proxy";
import { KickChannelResponse } from "./model/kick-channel-response";

const API_BASE_URL = "https://kick.com";
const GET_FOLLOWING_CHANNELS_API_URL = `${API_BASE_URL}/api/v2/channels/followed`;
const SESSION_COOKIE_NAME = "session_token";

type CookieQuery = chrome.cookies.GetAllDetails & {
  partitionKey?: Record<string, unknown>;
};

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
    const cookieHeaders = await this.tryMakeCookieAuthHeaders();
    if (cookieHeaders) {
      return this.handleFetchResponse(await this.fetchWithHeaders(url, cookieHeaders));
    }

    console.warn("Kick session_token not found via cookies API, trying content-script proxy");
    return this.fetchKickViaContentScript(url);
  }

  private async fetchWithHeaders(url: string, headers: Record<string, string>): Promise<Response> {
    try {
      return await fetch(url, { headers, redirect: "error" });
    } catch (e) {
      throw new NetworkError(`fetch failed: ${e}`);
    }
  }

  private async fetchKickViaContentScript(url: string): Promise<Response> {
    const kickTabIds = await this.findKickTabIds();
    if (kickTabIds.length === 0) {
      throw new MissingSessionTokenError(
        "session_token cookie not found; open kick.com in a tab and log in",
      );
    }

    const request: KickApiFetchRequest = {
      messageType: ChromeMessageType.KICK_API_FETCH,
      url,
    };

    let lastError: unknown;
    for (const tabId of kickTabIds) {
      try {
        const proxyResponse = await this.proxyFetchOnTab(tabId, request);
        if (!proxyResponse) {
          continue;
        }
        if (proxyResponse.networkError) {
          throw new NetworkError(`content-script fetch failed: ${proxyResponse.statusText}`);
        }
        return this.handleFetchResponse(responseFromProxyResult(proxyResponse));
      } catch (e) {
        lastError = e;
        if (e instanceof NetworkError) {
          throw e;
        }
      }
    }

    const detail = lastError instanceof Error ? lastError.message : "no content script responded";
    throw new MissingSessionTokenError(
      `session_token cookie not found and content-script proxy failed: ${detail}`,
    );
  }

  private async findKickTabIds(): Promise<number[]> {
    const tabsFromPatterns = await chrome.tabs.query({ url: KICK_TAB_URL_PATTERNS });
    const allTabs = await chrome.tabs.query({});
    const tabIds = new Set<number>();
    for (const tab of [...tabsFromPatterns, ...allTabs]) {
      if (tab.id === undefined || tab.url === undefined) {
        continue;
      }
      try {
        if (isKickHostname(new URL(tab.url).hostname)) {
          tabIds.add(tab.id);
        }
      } catch {
        // ignore malformed tab URLs
      }
    }
    return [...tabIds];
  }

  private async proxyFetchOnTab(
    tabId: number,
    request: KickApiFetchRequest,
  ): Promise<KickApiFetchResponse | null> {
    try {
      const proxyResponse = (await chrome.tabs.sendMessage(tabId, request)) as
        KickApiFetchResponse | undefined;
      if (proxyResponse?.messageType === ChromeMessageType.KICK_API_FETCH) {
        return proxyResponse;
      }
    } catch (e) {
      console.warn("Kick content-script message failed, trying MAIN-world injection", tabId, e);
    }

    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        world: "MAIN",
        func: fetchKickApiInMainWorld,
        args: [request.url],
      });
      const proxyResponse = results?.[0]?.result as KickApiFetchResponse | undefined;
      if (proxyResponse?.messageType === ChromeMessageType.KICK_API_FETCH) {
        return proxyResponse;
      }
    } catch (e) {
      console.warn("Kick MAIN-world injection failed", tabId, e);
    }

    return null;
  }

  private async handleFetchResponse(response: Response): Promise<Response> {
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

  private async tryMakeCookieAuthHeaders(): Promise<Record<string, string> | null> {
    const sessionTokenCookies = await this.findSessionTokenCookies();
    if (sessionTokenCookies.length === 0) {
      await this.logMissingCookieDiagnostics();
      return null;
    }
    if (sessionTokenCookies.length > 1) {
      this.logDuplicateCookieDiagnostics(sessionTokenCookies);
    }
    const latestCookie = sessionTokenCookies.reduce((latest, cookie) =>
      (cookie.expirationDate ?? 0) > (latest.expirationDate ?? 0) ? cookie : latest,
    );
    const decodedValue = decodeURIComponent(latestCookie.value);
    return {
      Authorization: "Bearer " + decodedValue,
    };
  }

  private async findSessionTokenCookies(): Promise<chrome.cookies.Cookie[]> {
    const queries: CookieQuery[] = [
      { domain: "kick.com", name: SESSION_COOKIE_NAME, partitionKey: {} },
      { domain: "kick.com", name: SESSION_COOKIE_NAME },
      { name: SESSION_COOKIE_NAME, partitionKey: {} },
      { name: SESSION_COOKIE_NAME, partitionKey: { topLevelSite: "https://kick.com" } },
      { name: SESSION_COOKIE_NAME, partitionKey: { topLevelSite: "https://www.kick.com" } },
    ];

    const seen = new Set<string>();
    const cookies: chrome.cookies.Cookie[] = [];
    for (const query of queries) {
      const batch = await chrome.cookies.getAll(query as chrome.cookies.GetAllDetails);
      for (const cookie of batch) {
        if (!isKickHostname(cookie.domain.replace(/^\./, ""))) {
          continue;
        }
        const partitionKey = (cookie as { partitionKey?: unknown }).partitionKey ?? null;
        const key = `${cookie.storeId}:${cookie.domain}:${cookie.path}:${JSON.stringify(partitionKey)}:${cookie.value}`;
        if (seen.has(key)) {
          continue;
        }
        seen.add(key);
        cookies.push(cookie);
      }
    }
    return cookies;
  }

  private async logMissingCookieDiagnostics(): Promise<void> {
    try {
      const stores = await chrome.cookies.getAllCookieStores();
      const allNamedCookies = await chrome.cookies.getAll({
        name: SESSION_COOKIE_NAME,
        partitionKey: {},
      } as chrome.cookies.GetAllDetails);
      console.error("Kick session_token cookie not found", {
        domain: "kick.com",
        cookieStores: stores.map((store) => ({ id: store.id, tabCount: store.tabIds.length })),
        sessionTokenCookiesFound: allNamedCookies.map((cookie) => ({
          domain: cookie.domain,
          path: cookie.path,
          storeId: cookie.storeId,
          partitionKey: (cookie as { partitionKey?: unknown }).partitionKey ?? null,
        })),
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
