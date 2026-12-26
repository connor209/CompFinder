"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Wordmark } from "./ui";

const TABS = [
  ["/", "Search", "M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm4.5 10.5L20 20", (p) => p === "/" || p.startsWith("/card")],
  ["/market", "Market", "M4 17l5-6 4 3 7-9M15 5h5v5", (p) => p.startsWith("/market") || p.startsWith("/artist")],
  ["/sets", "Sets", "M5 4h9v13H5zM9 7h10v13H9", (p) => p.startsWith("/set")],
  ["/watchlist", "Watchlist", "M12 4l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6-5-2.9-5 2.9 1.2-5.6L4 9.8l5.6-.6z", (p) => p.startsWith("/watchlist")],
  ["/portfolio", "Portfolio", "M4 8h16v11H4zM9 8V5h6v3", (p) => p.startsWith("/portfolio")]
];

/** Tabs along the bottom on a phone, a bar along the top on anything wider. */
export default function SiteNav() {
  const path = usePathname() || "/";
  return (
    <nav className="sitenav" aria-label="Main">
      <div className="sitenav-in">
        <span className="sitenav-mark"><Wordmark href="/" size={15} inline /></span>
        {TABS.map(([href, label, d, on]) => (
          <Link key={href} href={href} aria-current={on(path) ? "page" : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
