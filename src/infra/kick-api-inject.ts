// Injected into the page MAIN world via chrome.scripting.executeScript.
// Must not import other modules — Chrome serializes this function by source.
export function fetchKickApiInMainWorld(url: string) {
  return fetch(url, { credentials: "include", redirect: "error" })
    .then((response) =>
      response.text().then((body) => ({
        messageType: "KICK_API_FETCH",
        ok: response.ok,
        status: response.status,
        statusText: response.statusText,
        contentType: response.headers.get("content-type"),
        body,
      })),
    )
    .catch((e) => ({
      messageType: "KICK_API_FETCH",
      ok: false,
      status: 0,
      statusText: String(e),
      contentType: null,
      body: "",
      networkError: true,
    }));
}
