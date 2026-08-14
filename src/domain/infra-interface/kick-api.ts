import { KickChannel, KickChannels } from "../model/kick-channel";
import { LivestreamThumbnail } from "../model/livestream-thumbnail";

export interface KickApi {
  getLiveChannels(): Promise<KickChannel[]>;
  getFollowingChannels(offset: number): Promise<KickChannels>;
  getLivestreamThumbnail(channelSlug: string): Promise<LivestreamThumbnail | undefined>;
}
