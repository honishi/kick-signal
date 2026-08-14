import {
  AccessBlockedError,
  MissingSessionTokenError,
  NetworkError,
  UnauthorizedError,
} from "../../src/domain/model/error";
import { KickApiImpl } from "../../src/infra/kick-api";

function makeCookie(value: string, expirationDate?: number): chrome.cookies.Cookie {
  return {
    domain: ".kick.com",
    expirationDate,
    hostOnly: false,
    httpOnly: false,
    name: "session_token",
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
  let api: KickApiImpl;

  beforeEach(() => {
    getAllMock = jest.fn();
    global.chrome = {
      cookies: {
        getAll: getAllMock,
        getAllCookieStores: jest.fn().mockResolvedValue([]),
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

  describe("session_token cookie selection", () => {
    test("queries cookies by API URL so only applicable cookies are considered", async () => {
      getAllMock.mockResolvedValue([makeCookie("token", 1000)]);
      await api.getFollowingChannels(0);
      expect(getAllMock).toHaveBeenCalledWith({
        url: "https://kick.com/",
        name: "session_token",
      });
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

    test("URL-decodes the cookie value", async () => {
      getAllMock.mockResolvedValue([makeCookie("abc%7Cdef", 1000)]);
      await api.getFollowingChannels(0);
      expect(sentHeaders().Authorization).toBe("Bearer abc|def");
    });

    test("throws MissingSessionTokenError without sending a request when no session_token cookie exists", async () => {
      getAllMock.mockResolvedValue([]);
      await expect(api.getFollowingChannels(0)).rejects.toMatchObject({
        name: "MissingSessionTokenError",
        diagnostics: expect.objectContaining({ cookieStores: [] }),
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  describe("getLivestream", () => {
    beforeEach(() => {
      getAllMock.mockResolvedValue([makeCookie("valid-token", 1000)]);
    });

    test("returns the thumbnail and start time for a live channel", async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({
          data: {
            created_at: "2026-08-14T08:57:34.000000Z",
            thumbnail: {
              src: "https://images.kick.com/video_thumbnails/a/b/720.webp",
              srcset: "https://images.kick.com/video_thumbnails/a/b/1080.webp 1920w",
            },
          },
        }),
      });
      const livestream = await api.getLivestream("somechannel");
      expect(fetchMock.mock.calls[0][0]).toBe(
        "https://kick.com/api/v2/channels/somechannel/livestream",
      );
      expect(livestream).toEqual({
        thumbnail: {
          src: "https://images.kick.com/video_thumbnails/a/b/720.webp",
          srcset: "https://images.kick.com/video_thumbnails/a/b/1080.webp 1920w",
        },
        startedAt: new Date("2026-08-14T08:57:34.000000Z"),
      });
    });

    test("returns undefined when the channel is offline (data is null)", async () => {
      fetchMock.mockResolvedValue({ ok: true, json: async () => ({ data: null }) });
      await expect(api.getLivestream("somechannel")).resolves.toBeUndefined();
    });

    test("returns a livestream without thumbnail when the CDN has not generated one yet", async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({ data: { created_at: "2026-08-14T08:57:34.000000Z", thumbnail: null } }),
      });
      await expect(api.getLivestream("somechannel")).resolves.toEqual({
        thumbnail: undefined,
        startedAt: new Date("2026-08-14T08:57:34.000000Z"),
      });
    });

    test("omits startedAt when created_at is missing or invalid", async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({ data: { created_at: "not-a-date", thumbnail: null } }),
      });
      await expect(api.getLivestream("somechannel")).resolves.toEqual({
        thumbnail: undefined,
        startedAt: undefined,
      });
    });
  });

  describe("API error handling", () => {
    beforeEach(() => {
      getAllMock.mockResolvedValue([makeCookie("valid-token", 1000)]);
    });

    test("throws UnauthorizedError with status diagnostics on 401 response", async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 401 });
      await expect(api.getFollowingChannels(0)).rejects.toThrow(UnauthorizedError);
      await expect(api.getFollowingChannels(0)).rejects.toMatchObject({
        diagnostics: expect.objectContaining({ status: 401 }),
      });
    });

    test("throws AccessBlockedError on 403 response", async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 403 });
      await expect(api.getFollowingChannels(0)).rejects.toThrow(AccessBlockedError);
    });

    test("attaches response metadata and cookie attributes to diagnostics, without the cookie value", async () => {
      fetchMock.mockResolvedValue({
        ok: false,
        status: 403,
        url: "https://kick.com/api/v2/channels/followed",
        redirected: false,
        headers: new Headers({
          "content-type": "application/json",
          server: "cloudflare",
          "cf-ray": "abc123-NRT",
        }),
        clone: () => ({ text: async () => '{"error":"blocked"}' }),
      });
      const error = await api.getFollowingChannels(0).catch((e) => e);
      expect(error).toBeInstanceOf(AccessBlockedError);
      expect(error.diagnostics).toMatchObject({
        status: 403,
        cfRay: "abc123-NRT",
        server: "cloudflare",
        bodyPreview: '{"error":"blocked"}',
        sessionCookie: expect.objectContaining({ domain: ".kick.com", valueLength: 11 }),
      });
      expect(JSON.stringify(error.diagnostics)).not.toContain("valid-token");
    });

    test("includes all cookie candidates in diagnostics when duplicates exist, without values", async () => {
      getAllMock.mockResolvedValue([
        makeCookie("stale-token", 1000),
        makeCookie("fresh-token", 2000),
      ]);
      fetchMock.mockResolvedValue({ ok: false, status: 401 });
      const error = await api.getFollowingChannels(0).catch((e) => e);
      expect(error.diagnostics.sessionCookie).toMatchObject({ candidateCount: 2 });
      expect(error.diagnostics.sessionCookie.candidates).toHaveLength(2);
      expect(JSON.stringify(error.diagnostics)).not.toContain("stale-token");
      expect(JSON.stringify(error.diagnostics)).not.toContain("fresh-token");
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
