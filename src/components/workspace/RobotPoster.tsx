"use client";
import { useSyncExternalStore } from "react";

const KEY = "cadstream-robot-picture";
const none = () => () => {};

/** Remembers the last robot's picture, so the next visit shows it before anything has loaded */
export function rememberRobotPicture(url: string | null | undefined) {
  try {
    if (url) localStorage.setItem(KEY, url);
  } catch {
    // Storage is off: the next visit starts without the picture
  }
}

function lastPicture() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Fills the 3D area with the robot's saved picture until the model can be turned around */
export function RobotPoster({ url, status }: {
  /** The project's picture; undefined = not known yet, use the one from the last visit */
  url?: string | null;
  status: string;
}) {
  const last = useSyncExternalStore(none, lastPicture, () => null);
  const src = url === undefined ? last : url;
  return (
    <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden bg-[radial-gradient(ellipse_at_top,#62656b_0%,#3a3c41_50%,#1c1d20_100%)]">
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="absolute inset-0 h-full w-full object-contain p-[6%] drop-shadow-[0_24px_28px_rgba(0,0,0,0.45)]" />
      )}
      <div role="status" className={`absolute left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-white/95 px-4 py-1.5 text-sm font-medium text-neutral-700 shadow-lg ${src ? "bottom-6" : "top-1/2 -translate-y-1/2"}`}>
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-neutral-800 border-t-transparent" />
        {status}
      </div>
    </div>
  );
}
