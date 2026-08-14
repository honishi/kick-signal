export type LivestreamThumbnail = {
  src: string;
  // srcset with multiple resolutions (160-1080px); lets the browser pick the
  // best size for the rendered width.
  srcset: string | null;
};

export type Livestream = {
  // Undefined while the CDN has not generated a thumbnail yet.
  thumbnail: LivestreamThumbnail | undefined;
  // Stream start time; undefined if the API omits it.
  startedAt: Date | undefined;
};
