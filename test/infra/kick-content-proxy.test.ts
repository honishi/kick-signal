import { SoundType } from "../../src/domain/model/sound-type";
import { ChromeMessageType } from "../../src/infra/chrome_message/message";
import {
  fetchKickApiInPageContext,
  isKickApiFetchRequest,
  isKickHostname,
} from "../../src/infra/kick-content-proxy";

describe("kick-content-proxy", () => {
  describe("isKickApiFetchRequest", () => {
    test("returns true for a KICK_API_FETCH message", () => {
      expect(
        isKickApiFetchRequest({
          messageType: ChromeMessageType.KICK_API_FETCH,
          url: "https://kick.com/api/v2/channels/followed",
        }),
      ).toBe(true);
    });

    test("returns false for other message types", () => {
      expect(
        isKickApiFetchRequest({
          messageType: ChromeMessageType.PLAY_SOUND,
          options: { sound: SoundType.DEFAULT, volume: 1 },
        }),
      ).toBe(false);
    });
  });

  describe("isKickHostname", () => {
    test.each([
      ["kick.com", true],
      ["www.kick.com", true],
      ["api.kick.com", true],
      ["example.com", false],
    ])("returns %s -> %s", (hostname, expected) => {
      expect(isKickHostname(hostname)).toBe(expected);
    });
  });

  describe("fetchKickApiInPageContext", () => {
    let fetchMock: jest.Mock;

    beforeEach(() => {
      fetchMock = jest.fn();
      global.fetch = fetchMock as unknown as typeof fetch;
    });

    test("returns response metadata from a successful page-context fetch", async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: "OK",
        headers: { get: () => "application/json" },
        text: async () => '{"channels":[]}',
      });
      const result = await fetchKickApiInPageContext("https://kick.com/api/v2/channels/followed");
      expect(fetchMock).toHaveBeenCalledWith("https://kick.com/api/v2/channels/followed", {
        credentials: "include",
        redirect: "error",
      });
      expect(result).toMatchObject({
        messageType: ChromeMessageType.KICK_API_FETCH,
        ok: true,
        status: 200,
        body: '{"channels":[]}',
      });
    });

    test("returns networkError when fetch throws", async () => {
      fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
      const result = await fetchKickApiInPageContext("https://kick.com/api/v2/channels/followed");
      expect(result.networkError).toBe(true);
      expect(result.status).toBe(0);
    });
  });
});
