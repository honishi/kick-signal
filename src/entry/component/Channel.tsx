import React, { useEffect, useState } from "react";
import Switch from "react-switch";
import { twMerge } from "tailwind-merge";
import { container } from "tsyringe";

import { InjectTokens } from "../../di/inject-tokens";
import { KickChannel } from "../../domain/model/kick-channel";
import { Livestream } from "../../domain/model/livestream";
import { Popup } from "../../domain/usecase/popup";

export function LiveChannelCard(props: { channel: KickChannel; className?: string }) {
  const popup = container.resolve<Popup>(InjectTokens.Popup);
  const { isChecked, setAutoOpen } = useAutoOpen(props.channel.channelSlug);
  const [livestream, setLivestream] = useState<Livestream | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    popup
      .getLivestream(props.channel.channelSlug)
      .then((livestream) => {
        if (!cancelled) {
          setLivestream(livestream);
        }
      })
      // A missing livestream detail is cosmetic; the card still works without it.
      .catch((e) => console.log("Failed to fetch livestream", e));
    return () => {
      cancelled = true;
    };
  }, [props.channel.channelSlug]);

  const title = props.channel.sessionTitle ?? "";
  const userName = props.channel.userUsername;

  return (
    <article
      onClick={() => openStream(props.channel)}
      className={twMerge(
        "group cursor-pointer overflow-hidden rounded-[10px] border border-black/10 bg-white transition-[box-shadow,transform] duration-150 hover:-translate-y-px hover:shadow-[0_6px_16px_rgba(15,18,22,0.16)] dark:border-white/10 dark:bg-white/5",
        props.className,
      )}
    >
      {/* Thumbnail */}
      <div className="relative aspect-video bg-black/10 dark:bg-white/10">
        <ThumbnailImage thumbnail={livestream?.thumbnail} />
        <div className="absolute top-2 left-2 flex items-center gap-[5px]">
          <span className="rounded-[3px] bg-[#e5342a] px-[5px] py-1 font-mono text-[9px] leading-none font-bold tracking-[0.06em] text-white">
            LIVE
          </span>
          {livestream?.startedAt && <UptimeBadge startedAt={livestream.startedAt} />}
        </div>
        <span className="absolute right-2 bottom-2 rounded-[3px] bg-black/75 px-1.5 py-1 font-mono text-[10px] leading-none font-semibold text-white">
          {props.channel.viewerCount.toLocaleString()} viewers
        </span>
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
          <span className="bg-kick-green-for-light dark:bg-kick-green-for-dark rounded-md px-3.5 py-2 text-[13px] font-bold text-black">
            ▶ {chrome.i18n.getMessage("enterStream")}
          </span>
        </div>
      </div>
      {/* Channel info */}
      <div className="flex items-center gap-2 px-2 pt-2.5 pb-3">
        <ProfileImage
          imageUrl={props.channel.profilePicture ?? undefined}
          isLive={true}
          className="h-7 w-7"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
          {/* Reserve two lines so cards in the same row keep aligned info rows. */}
          <div className="line-clamp-2 min-h-[2lh] text-[13px] break-words" title={title}>
            {title}
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="min-w-0 flex-none truncate text-[13px] font-semibold text-gray-600 dark:text-gray-300"
              style={{ maxWidth: props.channel.categoryName ? "60%" : "100%" }}
              title={userName}
            >
              {userName}
            </span>
            {props.channel.categoryName && (
              <span
                className="min-w-0 truncate rounded bg-black/10 px-1.5 py-0.5 text-[11px] text-black dark:bg-white/10 dark:text-white"
                title={props.channel.categoryName}
              >
                {props.channel.categoryName}
              </span>
            )}
          </div>
        </div>
        <AutoOpenToggle
          isChecked={isChecked}
          onChange={setAutoOpen}
          width={38}
          height={21}
          handleDiameter={17}
          showLabel={true}
        />
      </div>
    </article>
  );
}

export function OfflineChannelRow(props: { channel: KickChannel; className?: string }) {
  const { isChecked, setAutoOpen } = useAutoOpen(props.channel.channelSlug);

  return (
    <div
      onClick={() => openStream(props.channel)}
      className={twMerge(
        "flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 hover:bg-black/5 dark:hover:bg-white/5",
        props.className,
      )}
    >
      <ProfileImage
        imageUrl={props.channel.profilePicture ?? undefined}
        isLive={false}
        className="h-7 w-7"
      />
      <div
        className="min-w-0 flex-1 truncate text-[13px] text-gray-500"
        title={props.channel.userUsername}
      >
        {props.channel.userUsername}
      </div>
      <AutoOpenToggle
        isChecked={isChecked}
        onChange={setAutoOpen}
        width={38}
        height={21}
        handleDiameter={17}
        showLabel={false}
      />
    </div>
  );
}

function useAutoOpen(channelSlug: string) {
  const popup = container.resolve<Popup>(InjectTokens.Popup);
  const [isChecked, setIsChecked] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    async function fetchIsAutoOpen() {
      const isAutoOpen = await popup.isAutoOpenUser(channelSlug);
      setIsChecked(isAutoOpen);
    }
    fetchIsAutoOpen();
  }, [channelSlug]);

  async function setAutoOpen(checked: boolean) {
    setIsChecked(checked);
    await popup.setAutoOpenUser(channelSlug, checked);
  }

  return { isChecked, setAutoOpen };
}

function ThumbnailImage(props: { thumbnail: Livestream["thumbnail"] }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [props.thumbnail?.src]);

  if (!props.thumbnail || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <span className="font-mono text-[10px] font-bold tracking-[0.08em] text-gray-400">
          NO THUMBNAIL
        </span>
      </div>
    );
  }

  return (
    <img
      src={props.thumbnail.src}
      srcSet={props.thumbnail.srcset ?? undefined}
      sizes="210px"
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover"
    />
  );
}

function UptimeBadge(props: { startedAt: Date }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <span className="rounded-[3px] bg-black/70 px-[5px] py-1 font-mono text-[9px] leading-none font-semibold text-white">
      {formatUptime(now.getTime() - props.startedAt.getTime())}
    </span>
  );
}

function formatUptime(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => n.toString().padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

function AutoOpenToggle(props: {
  isChecked: boolean | undefined;
  onChange: (checked: boolean) => Promise<void>;
  width: number;
  height: number;
  handleDiameter: number;
  showLabel: boolean;
}) {
  if (props.isChecked === undefined) {
    return <div style={{ width: `${props.width}px` }} />;
  }

  return (
    // Keep toggle clicks from bubbling up to the card/row open-stream handler.
    <div
      className="flex flex-none flex-col items-center gap-[3px]"
      onClick={(e) => e.stopPropagation()}
    >
      <Switch
        checked={props.isChecked}
        onChange={props.onChange}
        onColor="#a0a0a0"
        onHandleColor="#6ad33e"
        handleDiameter={props.handleDiameter}
        uncheckedIcon={false}
        checkedIcon={false}
        boxShadow="0px 1px 5px rgba(0, 0, 0, 0.6)"
        activeBoxShadow="0px 0px 1px 10px rgba(0, 0, 0, 0.2)"
        height={props.height}
        width={props.width}
      />
      {props.showLabel && (
        <span className="font-mono text-[9px] leading-none tracking-[0.04em] text-gray-400">
          AUTO
        </span>
      )}
    </div>
  );
}

function ProfileImage(props: { imageUrl?: string; isLive: boolean; className?: string }) {
  const url = props.imageUrl ?? "../images/default-profile-pictures/default.jpeg";
  return (
    <div className={twMerge("h-10 w-10 flex-none", props.className)}>
      <img
        src={url}
        alt={url}
        className={`h-full w-full rounded-full object-cover ${props.isLive ? "border-kick-green-for-light dark:border-kick-green-for-dark border-2" : "opacity-50 grayscale"}`}
      />
    </div>
  );
}

function openStream(channel: KickChannel) {
  chrome.tabs.create({ active: true, url: makeLiveUrl(channel) });
}

function makeLiveUrl(channel: KickChannel) {
  return `https://kick.com/${channel.channelSlug}`;
}
