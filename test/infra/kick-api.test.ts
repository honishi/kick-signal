import {
  AccessBlockedError,
  MissingSessionTokenError,
  NetworkError,
  UnauthorizedError,
} from "../../src/domain/model/error";
import { ChromeMessageType } from "../../src/infra/chrome_message/message";
import { KickApiImpl } from "../../src/infra/kick-api";

function makeCookie(
  value: string,
  expirationDate?: number,
  partitionKey?: { topLevelSite?: string },
): chrome.cookies.Cookie {
  return {
    domain: ".kick.com",
    expirationDate,
    hostOnly: false,
    httpOnly: false,
    name: "session_token",
    partitionKey,
    path: "/",
    sameSite: "unspecified",
    secure: true,
    session: expirationDate === undefined,
    storeId: "0",
    value,
  } as chrome.cookies.Cookie;
}

describe("KickApiImpl", () => {
  let getAllMock: jest.Mock;
  let fetchMock: jest.Mock;
  let tabsQueryMock: jest.Mock;
  let tabsSendMessageMock: jest.Mock;
  let scriptingExecuteScriptMock: jest.Mock;
  let api: KickApiImpl;

  beforeEach(() => {
    getAllMock = jest.fn();
    tabsQueryMock = jest.fn().mockResolvedValue([]);
    tabsSendMessageMock = jest.fn();
    scriptingExecuteScriptMock = jest.fn();
    global.chrome = {
      cookies: {
        getAll: getAllMock,
        getAllCookieStores: jest.fn().mockResolvedValue([]),
      },
      tabs: {
        query: tabsQueryMock,
        sendMessage: tabsSendMessageMock,
      },
      scripting: {
        executeScript: scriptingExecuteScriptMock,
      },
    } as unknown as typeof chrome;
    fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ nextCursor: null, channels: [] }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;
    api = new KickApiImpl();
  });

  const sentHeaders = () => fetchMock.mock.calls[0][1].headers;

  const expectedGetAllQuery = {
    domain: "kick.com",
    name: "session_token",
    partitionKey: {},
  };

  describe("session_token cookie selection", () => {
    test("queries partitioned and unpartitioned cookies via domain and partitionKey", async () => {
      getAllMock.mockResolvedValue([makeCookie("token", 1000)]);
      await api.getFollowingChannels(0);
      expect(getAllMock).toHaveBeenCalledWith(expectedGetAllQuery);
    });

    test("uses the cookie expiring furthest in the future when duplicates exist", async () => {
      // A stale cookie can precede the fresh one in getAll's result order
      getAllMock.mockResolvedValue([
        makeCookie("stale-token", 1000),
        makeCookie("fresh-token", 2000),
      ]);
      await api.getFollowingChannels(0);
      expect(sentHeaders().Authorization).toBe("Bearer fresh-token");
    });

    test("prefers a persistent cookie over a session cookie", async () => {
      getAllMock.mockResolvedValue([
        makeCookie("session-scoped-token", undefined),
        makeCookie("persistent-token", 1000),
      ]);
      await api.getFollowingChannels(0);
      expect(sentHeaders().Authorization).toBe("Bearer persistent-token");
    });

    test("selects the latest-expiring token among partitioned cookies", async () => {
      getAllMock.mockResolvedValue([
        makeCookie("stale-partitioned-token", 1000, { topLevelSite: "https://kick.com" }),
        makeCookie("fresh-partitioned-token", 2000, { topLevelSite: "https://kick.com" }),
      ]);
      await api.getFollowingChannels(0);
      expect(getAllMock).toHaveBeenCalledWith(expectedGetAllQuery);
      expect(sentHeaders().Authorization).toBe("Bearer fresh-partitioned-token");
    });

    test("URL-decodes the cookie value", async () => {
      getAllMock.mockResolvedValue([makeCookie("abc%7Cdef", 1000)]);
      await api.getFollowingChannels(0);
      expect(sentHeaders().Authorization).toBe("Bearer abc|def");
    });

    test("throws MissingSessionTokenError when no cookie and no kick.com tab is open", async () => {
      getAllMock.mockResolvedValue([]);
      await expect(api.getFollowingChannels(0)).rejects.toThrow(MissingSessionTokenError);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(tabsQueryMock).toHaveBeenCalled();
      expect(tabsSendMessageMock).not.toHaveBeenCalled();
    });

    test("fetches via content-script proxy when cookies API returns nothing", async () => {
      getAllMock.mockResolvedValue([]);
      tabsQueryMock.mockResolvedValue([{ id: 42, url: "https://kick.com/" }]);
      tabsSendMessageMock.mockResolvedValue({
        messageType: ChromeMessageType.KICK_API_FETCH,
        ok: true,
        status: 200,
        statusText: "OK",
        contentType: "application/json",
        body: JSON.stringify({ nextCursor: null, channels: [] }),
      });
      await api.getFollowingChannels(0);
      expect(tabsSendMessageMock).toHaveBeenCalledWith(
        42,
        expect.objectContaining({
          messageType: ChromeMessageType.KICK_API_FETCH,
          url: "https://kick.com/api/v2/channels/followed",
        }),
      );
      expect(fetchMock).not.toHaveBeenCalled();
    });

    test("throws UnauthorizedError when content-script proxy returns 401", async () => {
      getAllMock.mockResolvedValue([]);
      tabsQueryMock.mockResolvedValue([{ id: 42, url: "https://kick.com/" }]);
      tabsSendMessageMock.mockResolvedValue({
        messageType: ChromeMessageType.KICK_API_FETCH,
        ok: false,
        status: 401,
        statusText: "Unauthorized",
        contentType: "application/json",
        body: "",
      });
      await expect(api.getFollowingChannels(0)).rejects.toThrow(UnauthorizedError);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    test("falls back to MAIN-world injection when sendMessage fails", async () => {
      getAllMock.mockResolvedValue([]);
      tabsQueryMock.mockResolvedValue([{ id: 42, url: "https://kick.com/" }]);
      tabsSendMessageMock.mockRejectedValue(new Error("Could not establish connection"));
      scriptingExecuteScriptMock.mockResolvedValue([
        {
          result: {
            messageType: ChromeMessageType.KICK_API_FETCH,
            ok: true,
            status: 200,
            statusText: "OK",
            contentType: "application/json",
            body: JSON.stringify({ nextCursor: null, channels: [] }),
          },
        },
      ]);
      await api.getFollowingChannels(0);
      expect(scriptingExecuteScriptMock).toHaveBeenCalledWith(
        expect.objectContaining({
          target: { tabId: 42 },
          world: "MAIN",
          args: ["https://kick.com/api/v2/channels/followed"],
        }),
      );
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe("API error handling", () => {
    beforeEach(() => {
      getAllMock.mockResolvedValue([makeCookie("valid-token", 1000)]);
    });

    test("throws UnauthorizedError on 401 response", async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 401 });
      await expect(api.getFollowingChannels(0)).rejects.toThrow(UnauthorizedError);
    });

    test("throws AccessBlockedError on 403 response", async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 403 });
      await expect(api.getFollowingChannels(0)).rejects.toThrow(AccessBlockedError);
    });

    test("throws a plain Error on other non-ok responses", async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 500 });
      const promise = api.getFollowingChannels(0);
      await expect(promise).rejects.toThrow("API error: 500");
      await expect(promise).rejects.not.toBeInstanceOf(UnauthorizedError);
    });

    test("throws NetworkError when fetch itself fails", async () => {
      fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
      await expect(api.getFollowingChannels(0)).rejects.toThrow(NetworkError);
    });
  });
});
