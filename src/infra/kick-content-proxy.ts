import {
  ChromeMessageType,
  KickApiFetchRequest,
  KickApiFetchResponse,
} from "./chrome_message/message";

export const KICK_TAB_URL_PATTERNS = [
  "https://kick.com/*",
  "https://www.kick.com/*",
  "*://kick.com/*",
  "*://*.kick.com/*",
];

export async function fetchKickApiInPageContext(url: string): Promise<KickApiFetchResponse> {
  try {
    const response = await fetch(url, {
      credentials: "include",
      redirect: "error",
    });
    return {
      messageType: ChromeMessageType.KICK_API_FETCH,
      ok: response.ok,
      status: response.status,
      statusText: response.statusText,
      contentType: response.headers.get("content-type"),
      body: await response.text(),
    };
  } catch (e) {
    return {
      messageType: ChromeMessageType.KICK_API_FETCH,
      ok: false,
      status: 0,
      statusText: String(e),
      contentType: null,
      body: "",
      networkError: true,
    };
  }
}

export function isKickApiFetchRequest(message: unknown): message is KickApiFetchRequest {
  return (
    typeof message === "object" &&
    message !== null &&
    "messageType" in message &&
    (message as KickApiFetchRequest).messageType === ChromeMessageType.KICK_API_FETCH
  );
}

export function isKickHostname(hostname: string): boolean {
  return hostname === "kick.com" || hostname.endsWith(".kick.com");
}

export function responseFromProxyResult(proxyResponse: KickApiFetchResponse): Response {
  return new Response(proxyResponse.body, {
    status: proxyResponse.status,
    statusText: proxyResponse.statusText,
    headers: proxyResponse.contentType ? { "content-type": proxyResponse.contentType } : undefined,
  });
}
