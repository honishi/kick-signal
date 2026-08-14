export type LivestreamThumbnail = {
  src: string;
  // srcset with multiple resolutions (160-1080px); lets the browser pick the
  // best size for the rendered width.
  srcset: string | null;
};
