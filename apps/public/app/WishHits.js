"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { readWatch } from "@/lib/collection";
import { hitsOf, keepTold, readTold, unseen, writeTold } from "@/lib/hits";
import { useLive } from "@/lib/use-live";
import { cardPath, money } from "@/lib/market/format";

/** On the front page: a card you want has come down to your price. Asks for nothing unless you set one. */
export default function WishHits() {
  const [list, setList] = useState([]), [told, setTold] = useState([]);
  useEffect(() => { setList(readWatch().filter((w) => w.targetPence)); setTold(readTold()); }, []);
  const ids = useMemo(() => list.map((w) => w.id), [list]);
  const { live, state } = useLive(ids);
  useEffect(() => { if (list.length && state === "ready" && live.size) writeTold(keepTold(readTold(), list, live)); }, [list, live, state]);
  const hits = unseen(hitsOf(list, live), told);
  if (!hits.length) return null;
  const [w] = hits;
  return (
    <p className="notice" role="status">
      {hits.length === 1
        ? <><Link className="link" href={cardPath(w.q)}>{[w.name, w.number].filter(Boolean).join(" ")}</Link> now sells for about {money(live.get(w.id).soldPence)}. You said you&rsquo;d pay {money(w.targetPence)}. </>
        : <>{hits.length} cards you want have come down to your price. </>}
      <Link className="link" href="/wishlist">See your wishlist</Link>
    </p>
  );
}
