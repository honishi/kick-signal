import React, { useEffect, useState } from "react";
import Switch from "react-switch";
import { twMerge } from "tailwind-merge";
import { container } from "tsyringe";

import { InjectTokens } from "../../di/inject-tokens";
import { KickChannel } from "../../domain/model/kick-channel";
import { LivestreamThumbnail } from "../../domain/model/livestream-thumbnail";
import { Popup } from "../../domain/usecase/popup";

const gridItemWidth = 240;

export default function Channel(props: { channel: KickChannel; className?: string }) {
  const popup = container.resolve<Popup>(InjectTokens.Popup);

  const onClick = async function () {
    console.log("onclick");
    await chrome.tabs.create({ active: true, url: makeLiveUrl(props.channel) });
  };
  const [isChecked, setIsChecked] = useState<boolean | undefined>(undefined);
  const [thumbnail, setThumbnail] = useState<LivestreamThumbnail | undefined>(undefined);

  useEffect(() => {
    async function fetchIsAutoOpen() {
      const isAutoOpen = await popup.isAutoOpenUser(props.channel.channelSlug);
      setIsChecked(isAutoOpen);
    }
    fetchIsAutoOpen();
  }, [props.channel.channelSlug]);

  useEffect(() => {
    if (!props.channel.isLive) {
      return;
    }
    let cancelled = false;
    popup
      .getLivestreamThumbnail(props.channel.channelSlug)
      .then((thumbnail) => {
        if (!cancelled) {
          setThumbnail(thumbnail);
        }
      })
      // A missing thumbnail is cosmetic; the card still works without it.
      .catch((e) => console.log("Failed to fetch livestream thumbnail", e));
    return () => {
      cancelled = true;
    };
  }, [props.channel.channelSlug, props.channel.isLive]);

  async function handleChange(checked: boolean) {
    setIsChecked(checked);
    await popup.setAutoOpenUser(props.channel.channelSlug, checked);
  }

  if (isChecked === undefined) {
    return <div className="h-16" />;
  }

  const title = props.channel.sessionTitle ?? "";
  const userName = props.channel.userUsername;
  const toolTip = props.channel.isLive ? `${title} (${userName})` : undefined;

  return (
    <div className={twMerge("flex min-h-16 items-center justify-between pr-8", props.className)}>
      <a href="" onClick={onClick} className="block w-full transition-transform hover:scale-[1.03]">
        {thumbnail && (
          <LivestreamThumbnailImage thumbnail={thumbnail} className="mb-2" title={toolTip} />
        )}
        {/* Channel info */}
        <div className="flex min-w-0 items-center" style={{ maxWidth: `${gridItemWidth}px` }}>
          <div className="flex-none">
            <ProfileImage
              imageUrl={props.channel.profilePicture ?? undefined}
              isLive={props.channel.isLive}
            />
          </div>
          {/* Channel text */}
          <div className="ml-4 flex min-w-0 flex-1 flex-col" title={toolTip}>
            <Title title={title} />
            <UserName userName={userName} isLive={props.channel.isLive} />
            <CategoryViewerCount
              category={props.channel.categoryName}
              viewerCount={props.channel.viewerCount}
              isLive={props.channel.isLive}
              className="mt-1"
            />
          </div>
        </div>
      </a>
      <div className="w-2"></div>
      <Switch
        checked={isChecked}
        onChange={handleChange}
        onColor="#a0a0a0"
        onHandleColor="#6ad33e"
        handleDiameter={20}
        uncheckedIcon={false}
        checkedIcon={false}
        boxShadow="0px 1px 5px rgba(0, 0, 0, 0.6)"
        activeBoxShadow="0px 0px 1px 10px rgba(0, 0, 0, 0.2)"
        height={14}
        width={32}
      />
    </div>
  );
}

function LivestreamThumbnailImage(props: {
  thumbnail: LivestreamThumbnail;
  title?: string;
  className?: string;
}) {
  return (
    <img
      src={props.thumbnail.src}
      srcSet={props.thumbnail.srcset ?? undefined}
      sizes={`${gridItemWidth}px`}
      alt=""
      title={props.title}
      loading="lazy"
      className={twMerge("aspect-video w-full rounded object-cover", props.className)}
      style={{ maxWidth: `${gridItemWidth}px` }}
    />
  );
}

function ProfileImage(props: { imageUrl?: string; isLive: boolean; className?: string }) {
  const url = props.imageUrl ?? "../images/default-profile-pictures/default.jpeg";
  return (
    <div className={twMerge("h-10 w-10", props.className)}>
      <img
        src={url}
        alt={url}
        className={`h-full w-full rounded-full object-cover ${props.isLive ? "border-kick-green-for-light dark:border-kick-green-for-dark border-2" : "opacity-50 grayscale"}`}
      />
    </div>
  );
}

function Title(props: { title: string; className?: string }) {
  return (
    <div className={twMerge("line-clamp-1 text-sm break-words", props.className)}>
      {props.title}
    </div>
  );
}

function UserName(props: { userName: string; isLive: boolean; className?: string }) {
  return (
    <div
      className={twMerge(
        `line-clamp-1 text-sm break-words ${props.isLive ? "" : "text-opacity-80 text-gray-500"}`,
        props.className,
      )}
    >
      {props.userName}
    </div>
  );
}

function CategoryViewerCount(props: {
  category: string;
  viewerCount: number;
  isLive: boolean;
  className?: string;
}) {
  if (!props.isLive) {
    return null;
  }

  return (
    <div className={twMerge("flex items-center justify-between text-xs", props.className)}>
      <div className="truncate rounded bg-black/10 px-2 py-0.5 text-black dark:bg-white/10 dark:text-white">
        {props.category}
      </div>

      <div className="ml-2 flex items-center">
        <div className="bg-kick-green-for-light dark:bg-kick-green-for-dark mr-1 h-2 w-2 rounded-full"></div>
        <span className="text-gray-500">{props.viewerCount.toLocaleString()}</span>
      </div>
    </div>
  );
}

function makeLiveUrl(channel: KickChannel) {
  return `https://kick.com/${channel.channelSlug}`;
}
