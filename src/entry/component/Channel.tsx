import React, { useEffect, useState } from "react";
import Switch from "react-switch";
import { twMerge } from "tailwind-merge";
import { container } from "tsyringe";

import { InjectTokens } from "../../di/inject-tokens";
import { KickChannel } from "../../domain/model/kick-channel";
import { Livestream } from "../../domain/model/livestream";
import { Popup } from "../../domain/usecase/popup";

// Shared style for the semi-transparent dark badges overlaid on thumbnails
// (uptime, category, viewer count). Common to light and dark themes.
const darkBadgeClass =
  "rounded-[3px] bg-[#101010]/70 px-[5px] py-[3px] font-mono text-[9px] leading-none font-semibold text-[#f0f0f0]";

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
  const viewerCount = props.channel.viewerCount;

  return (
    <article
      onClick={() => openStream(props.channel)}
      className={twMerge(
        "cursor-pointer overflow-hidden rounded-lg border border-[#e3e3e3] bg-white transition-[box-shadow,transform] duration-150 hover:-translate-y-px hover:shadow-[0_6px_16px_rgba(16,16,16,0.14)] dark:border-[#333333] dark:bg-[#1b1b1b] dark:hover:shadow-[0_6px_16px_rgba(0,0,0,0.5)]",
        props.className,
      )}
    >
      {/* Thumbnail with overlays: LIVE + uptime (top-left), auto-open toggle
          (top-right), category (bottom-left), viewer count (bottom-right). */}
      <div className="relative aspect-video bg-[#e6e6e6] dark:bg-[#2a2a2a]">
        <ThumbnailImage thumbnail={livestream?.thumbnail} />
        <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
          <span className="rounded-[3px] bg-[#e5342a] px-1 py-[3px] font-mono text-[9px] leading-none font-bold text-white">
            LIVE
          </span>
          {livestream?.startedAt && <UptimeBadge startedAt={livestream.startedAt} />}
        </div>
        <div className="absolute top-1.5 right-1.5">
          <AutoOpenToggle
            userName={userName}
            isChecked={isChecked}
            onChange={setAutoOpen}
            width={34}
            height={19}
            handleDiameter={15}
            onThumbnail={true}
          />
        </div>
        {props.channel.categoryName && (
          <span
            className={twMerge(
              darkBadgeClass,
              "absolute bottom-1.5 left-1.5 max-w-[100px] truncate",
            )}
            title={props.channel.categoryName}
          >
            {props.channel.categoryName}
          </span>
        )}
        <span
          className={twMerge(darkBadgeClass, "absolute right-1.5 bottom-1.5 tabular-nums")}
          title={`${viewerCount.toLocaleString()} viewers`}
        >
          {viewerCount.toLocaleString()}
        </span>
      </div>
      {/* Channel info: streamer name on the first line, title on the second. */}
      <div className="flex items-center gap-2 px-[10px] pt-[9px] pb-[11px]">
        <ProfileImage
          imageUrl={props.channel.profilePicture ?? undefined}
          isLive={true}
          className="h-7 w-7"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div
            className="truncate text-xs font-semibold text-[#5a5a5a] dark:text-[#b8b8b8]"
            title={userName}
          >
            {userName}
          </div>
          {/* min-h reserves two lines so card height stays the same for short titles. */}
          <div className="line-clamp-2 min-h-[2lh] text-xs break-words" title={title}>
            {title}
          </div>
        </div>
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
        "flex cursor-pointer items-center gap-[9px] rounded-md px-1 py-1.5 hover:bg-[#e6e6e6] dark:hover:bg-[#262626]",
        props.className,
      )}
    >
      <ProfileImage
        imageUrl={props.channel.profilePicture ?? undefined}
        isLive={false}
        className="h-7 w-7"
      />
      <div
        className="min-w-0 flex-1 truncate text-xs text-[#8a8a8a]"
        title={props.channel.userUsername}
      >
        {props.channel.userUsername}
      </div>
      <AutoOpenToggle
        userName={props.channel.userUsername}
        isChecked={isChecked}
        onChange={setAutoOpen}
        width={38}
        height={21}
        handleDiameter={17}
        onThumbnail={false}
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
        <span className="font-mono text-[9px] leading-none font-bold tracking-[0.08em] text-[#9a9a9a]">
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
    <span className="rounded-[3px] bg-[#101010]/70 px-1 py-[3px] font-mono text-[9px] leading-none font-semibold text-[#f0f0f0] tabular-nums">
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

// The existing green definitions (tailwind.css); react-switch takes hex colors
// as props, so resolve the theme variant here instead of via CSS classes.
function kickGreen(): string {
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "#87f950" : "#6cc740";
}

function AutoOpenToggle(props: {
  userName: string;
  isChecked: boolean | undefined;
  onChange: (checked: boolean) => Promise<void>;
  width: number;
  height: number;
  handleDiameter: number;
  // Thumbnail-overlay variant: dark track and a light outline so the toggle
  // stays visible on top of bright imagery.
  onThumbnail: boolean;
}) {
  if (props.isChecked === undefined) {
    return <div style={{ width: `${props.width}px` }} />;
  }

  const tooltip = chrome.i18n.getMessage("autoOpenToggle", [props.userName]);
  const trackColor = props.onThumbnail ? "#303030" : "#9a9a9a";

  return (
    // Keep toggle clicks from bubbling up to the card/row open-stream handler.
    <div
      className={twMerge(
        "flex flex-none leading-none",
        props.onThumbnail && "rounded-full border border-[#f0f0f0]/35",
      )}
      title={tooltip}
      onClick={(e) => e.stopPropagation()}
    >
      <Switch
        checked={props.isChecked}
        onChange={props.onChange}
        onColor={trackColor}
        offColor={trackColor}
        onHandleColor={kickGreen()}
        offHandleColor="#ffffff"
        handleDiameter={props.handleDiameter}
        uncheckedIcon={false}
        checkedIcon={false}
        boxShadow="0px 1px 5px rgba(0, 0, 0, 0.6)"
        activeBoxShadow="0px 0px 1px 10px rgba(0, 0, 0, 0.2)"
        height={props.height}
        width={props.width}
        aria-label={tooltip}
      />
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
