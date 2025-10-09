import { SoundType } from "../../domain/model/sound-type";

export enum ChromeMessageType {
  PLAY_SOUND = "PLAY_SOUND",
}

export interface PlaySoundOptions {
  sound: SoundType;
  volume: number;
  customSoundFile?: string | null;
}

export type ChromeMessage = {
  messageType: ChromeMessageType.PLAY_SOUND;
  options: PlaySoundOptions;
};
