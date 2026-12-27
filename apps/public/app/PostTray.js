"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TRAY_CHANGED, readTray, trayOn, writeTray } from "@/lib/studio/tray";

function useTray() {
  const [t, setT] = useState({ on: false, ids: [] });
  useEffect(() => {
    const sync = () => setT({ on: trayOn(), ids: readTray() });
    sync();
    window.addEventListener(TRAY_CHANGED, sync);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener(TRAY_CHANGED, sync); window.removeEventListener("storage", sync); };
  }, []);
  return t;
}

/** "Add to post" on a card. Nothing at all for a visitor. */
export function TrayButton({ id, className = "btn ghost" }) {
  const { on, ids } = useTray();
  if (!on || !id) return null;
  const has = ids.includes(Number(id));
  return <button type="button" className={className} aria-pressed={has} onClick={() => writeTray(has ? ids.filter((x) => x !== Number(id)) : [...ids, Number(id)])}>{has ? "In your post tray" : "Add to a post"}</button>;
}

/** The tray itself, along the bottom while there is something in it. */
export default function PostTray() {
  const { on, ids } = useTray();
  const path = usePathname() || "";
  if (!on || !ids.length || path.startsWith("/studio")) return null;
  return (
    <div className="tray" role="status">
      <span><b>{ids.length}</b> in your post tray</span>
      <button type="button" className="link" onClick={() => writeTray([])}>Empty</button>
      <Link className="btn" href="/studio?tray=1">Make the post</Link>
    </div>
  );
}
