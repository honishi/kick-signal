import { SoundType } from "../../domain/model/sound-type";

export enum ChromeMessageType {
  PLAY_SOUND = "PLAY_SOUND",
  KICK_API_FETCH = "KICK_API_FETCH",
}

export interface PlaySoundOptions {
  sound: SoundType;
  volume: number;
  customSoundFile?: string | null;
}

export type PlaySoundMessage = {
  messageType: ChromeMessageType.PLAY_SOUND;
  options: PlaySoundOptions;
};

export type KickApiFetchRequest = {
  messageType: ChromeMessageType.KICK_API_FETCH;
  url: string;
};

export type KickApiFetchResponse = {
  messageType: ChromeMessageType.KICK_API_FETCH;
  ok: boolean;
  status: number;
  statusText: string;
  contentType: string | null;
  body: string;
  networkError?: boolean;
};

export type ChromeMessage = PlaySoundMessage | KickApiFetchRequest;
