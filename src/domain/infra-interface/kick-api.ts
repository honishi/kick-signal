import { KickChannel, KickChannels } from "../model/kick-channel";
import { Livestream } from "../model/livestream";

export interface KickApi {
  getLiveChannels(): Promise<KickChannel[]>;
  getFollowingChannels(offset: number): Promise<KickChannels>;
  getLivestream(channelSlug: string): Promise<Livestream | undefined>;
}
