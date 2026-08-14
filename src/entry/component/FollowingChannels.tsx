import React, { useEffect, useState } from "react";
import { container } from "tsyringe";

import { InjectTokens } from "../../di/inject-tokens";
import {
  AccessBlockedError,
  ErrorDiagnostics,
  KickApiError,
  MissingSessionTokenError,
  UnauthorizedError,
} from "../../domain/model/error";
import { KickChannel } from "../../domain/model/kick-channel";
import { Popup } from "../../domain/usecase/popup";
import { LiveChannelCard, OfflineChannelRow } from "./Channel";

type FetchErrorKind = "missing-session" | "unauthorized" | "blocked" | "generic";

type FetchError = {
  kind: FetchErrorKind;
  name: string;
  diagnostics: ErrorDiagnostics;
};

export function FollowingChannels(props: { refreshDate: Date }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FetchError | null>(null);
  const [channels, setChannels] = useState<KickChannel[]>([]);

  useEffect(() => {
    const fetchChannels = async () => {
      setChannels([]);
      setLoading(true);
      setError(null);
      try {
        const popup = container.resolve<Popup>(InjectTokens.Popup);
        let offset: number | null = 0;
        const MAX_PAGES = 100;
        let page = 0;
        do {
          const channels = await popup.getFollowingChannels(offset);
          setChannels((prevChannels) => [...prevChannels, ...channels.channels]);
          offset = channels.next;
          page++;
        } while (offset && page < MAX_PAGES);
      } catch (e) {
        const kind: FetchErrorKind =
          e instanceof MissingSessionTokenError
            ? "missing-session"
            : e instanceof UnauthorizedError
              ? "unauthorized"
              : e instanceof AccessBlockedError
                ? "blocked"
                : "generic";
        setError({
          kind,
          name: e instanceof Error ? e.name : "UnknownError",
          diagnostics: e instanceof KickApiError ? e.diagnostics : { message: String(e) },
        });
      } finally {
        setLoading(false);
      }
    };
    fetchChannels();
  }, [props.refreshDate]);

  if (error !== null) {
    return <ErrorLabel error={error} />;
  }

  if (!loading && channels.length === 0) {
    return <NoChannelsLabel />;
  }

  return (
    <>
      {channels.length > 0 && <ChannelSections channels={channels} />}
      {loading && <LoadingLabel />}
    </>
  );
}

function LoadingLabel() {
  const [dots, setDots] = React.useState(0);

  React.useEffect(() => {
    const interval = setInterval(() => {
      setDots((prevDots) => (prevDots + 1) % 7);
    }, 200);

    return () => clearInterval(interval);
  }, []);

  const loadingDots = ".".repeat(dots);
  return (
    <div className="m-4 flex w-full items-center gap-2 py-2 text-sm">Loading {loadingDots}</div>
  );
}

const errorMessageKeys: Record<FetchErrorKind, string> = {
  "missing-session": "missingSessionError",
  unauthorized: "unauthorizedError",
  blocked: "accessBlockedError",
  generic: "fetchError",
};

function ErrorLabel({ error }: { error: FetchError }) {
  return (
    <div className="m-4 flex w-full flex-col items-start gap-2 py-10 text-sm">
      <div>{chrome.i18n.getMessage(errorMessageKeys[error.kind])}</div>
      <DiagnosticsSummary error={error} />
      <CopyDiagnosticsButton error={error} />
    </div>
  );
}

function DiagnosticsSummary({ error }: { error: FetchError }) {
  const parts: string[] = [];
  const { status, cfRay } = error.diagnostics;
  if (typeof status === "number") {
    parts.push(`HTTP ${status}`);
  }
  if (typeof cfRay === "string" && cfRay.length > 0) {
    parts.push(`cf-ray: ${cfRay}`);
  }
  if (error.kind === "missing-session") {
    parts.push("cookie: not found");
  } else if (error.diagnostics.sessionCookie) {
    parts.push("cookie: found");
  }
  if (parts.length === 0) {
    return null;
  }
  return <div className="text-xs break-all opacity-60">{parts.join(" · ")}</div>;
}

function CopyDiagnosticsButton({ error }: { error: FetchError }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const onClick = () => {
    buildDiagnosticsText(error)
      .then((text) => navigator.clipboard.writeText(text))
      .then(() => setCopied(true))
      .catch((e) => console.log("Failed to copy diagnostics", e));
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded bg-black/10 px-2 py-1 text-xs text-black hover:bg-black/20 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
    >
      {chrome.i18n.getMessage(copied ? "diagnosticsCopied" : "copyDiagnostics")}
    </button>
  );
}

async function buildDiagnosticsText(error: FetchError): Promise<string> {
  return [
    `Kick Signal v${chrome.runtime.getManifest().version}`,
    `time: ${new Date().toISOString()}`,
    `userAgent: ${navigator.userAgent}`,
    `browser: ${JSON.stringify(await getBrowserBrands())}`,
    `grantedPermissions: ${JSON.stringify(await getGrantedPermissions())}`,
    `error: ${error.name}`,
    `diagnostics: ${JSON.stringify(error.diagnostics, null, 2)}`,
  ].join("\n");
}

// Identifies masquerading browsers: the UA string of Brave, Vivaldi, etc.
// reports plain Chrome, but userAgentData brands (and Brave's own API)
// reveal the actual browser.
async function getBrowserBrands(): Promise<unknown> {
  try {
    const nav = navigator as {
      userAgentData?: { brands?: { brand: string; version: string }[] };
      brave?: { isBrave?: () => Promise<boolean> };
    };
    const brands = nav.userAgentData?.brands ?? null;
    const isBrave = (await nav.brave?.isBrave?.()) ?? false;
    return { brands, isBrave };
  } catch (e) {
    return { error: String(e) };
  }
}

// Detects revoked site access or policy-blocked hosts, which are invisible in
// the manifest but break cookie and API access.
async function getGrantedPermissions(): Promise<unknown> {
  try {
    const granted = await chrome.permissions.getAll();
    return { permissions: granted.permissions ?? [], origins: granted.origins ?? [] };
  } catch (e) {
    return { error: String(e) };
  }
}

function NoChannelsLabel() {
  return (
    <div className="m-4 flex w-full items-center gap-2 py-10 text-sm">
      {chrome.i18n.getMessage("noLiveStreams")}
      <img src={randomNoChannelImage()} width="24" alt="No channels" />
    </div>
  );
}

function randomNoChannelImage() {
  const imageFiles = ["../images/no_stream/resident_sleeper.png"];
  const randomIndex = Math.floor(Math.random() * imageFiles.length);
  return imageFiles[randomIndex];
}

function ChannelSections({ channels }: { channels: KickChannel[] }) {
  const liveChannels = channels
    .filter((channel) => channel.isLive)
    .sort((a, b) => b.viewerCount - a.viewerCount);
  const offlineChannels = channels.filter((channel) => !channel.isLive);

  return (
    <>
      {liveChannels.length > 0 && (
        <section>
          <div className="flex items-center gap-2 pt-3.5 pb-2">
            <span className="h-[7px] w-[7px] flex-none rounded-full bg-[#e5342a]" />
            <span className="text-xs font-bold tracking-[0.04em] whitespace-nowrap text-[#3d3d3d] dark:text-[#d0d0d0]">
              {chrome.i18n.getMessage("liveSection")} {liveChannels.length}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-3 pb-3.5">
            {liveChannels.map((channel) => (
              <LiveChannelCard channel={channel} key={channel.channelSlug} />
            ))}
          </div>
        </section>
      )}
      {offlineChannels.length > 0 && (
        <section>
          <div
            className={
              liveChannels.length > 0
                ? "border-t border-[#e0e0e0] py-[11px] dark:border-[#333333]"
                : "py-[11px]"
            }
          >
            <span className="text-xs font-bold tracking-[0.04em] whitespace-nowrap text-[#8a8a8a]">
              {chrome.i18n.getMessage("offlineSection")} {offlineChannels.length}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-x-3 gap-y-[2px] pb-1.5">
            {offlineChannels.map((channel) => (
              <OfflineChannelRow channel={channel} key={channel.channelSlug} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
