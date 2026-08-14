/*
GET https://kick.com/api/v2/channels/{channel_slug}/livestream

While live:
{
	"data": {
		"id": 122195799,
		"slug": "92dc6145a9668e80-thursday-live-car-reveal",
		"session_title": "Friday Live - Pokémon Show",
		"created_at": "2026-08-14T08:57:34.000000Z",
		"language": "English",
		"is_mature": false,
		"viewers": 1457,
		"category": { ... },
		"playback_url": "https://fa723fc1b171.us-west-2.playback.live-video.net/...",
		"thumbnail": {
			"src": "https://images.kick.com/video_thumbnails/FDeS9ivfwc1N/fEinE9FZq3R7/720.webp?versionId=...",
			"srcset": "https://images.kick.com/video_thumbnails/FDeS9ivfwc1N/fEinE9FZq3R7/1080.webp?versionId=... 1920w, ..."
		}
	}
}

While offline:
{
	"data": null
}
*/

export type KickLivestreamResponse = {
  data: {
    created_at?: string | null;
    thumbnail?: {
      src?: string;
      srcset?: string;
    } | null;
  } | null;
};
