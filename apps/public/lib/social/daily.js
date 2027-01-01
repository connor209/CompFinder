/**
 * The daily posts as the site shows them, on the page the bio link opens. Only
 * ones that have really gone out. Server only: it reads with the service key.
 */
import { createServiceClient } from "../supabase.js";
import { NAMES } from "./queue.js";

/** The post's own cards. The video is the Top 5 again, so it isn't listed twice. */
const CARDS = {
  comp: (p) => [p.comp], top: (p) => p.top?.cards, guess: (p) => [p.guess], quiz: (p) => [p.quiz], answer: (p) => [p.answer],
  grades: (p) => [p.grades], budget: (p) => p.budget?.cards, pair: (p) => p.pair?.cards,
  movers: (p) => [...(p.moves?.up || []), ...(p.moves?.down || [])]
};

/** A Reel keeps its first frame beside it, which is what a page can show. */
const still = (r) => (r.files || []).find((f) => !/\.mp4$/.test(f));

/** [{ day, slot, title, picture, cards: [{ q, name, number, set }] }], newest first. Pure, so it can be tested. */
export function dailyFrom(rows, days) {
  const said = new Map(days.map((d) => [d.day, d.payload]));
  return rows.filter((r) => r.status === "posted" && CARDS[r.slot] && still(r) && said.has(r.day))
    .sort((a, b) => Date.parse(b.due_at) - Date.parse(a.due_at) || (a.slot < b.slot ? -1 : 1))
    .map((r) => {
      const p = said.get(r.day);
      return {
        day: r.day, slot: r.slot, title: r.slot === "top" && p.top?.set ? `Top 5: ${p.top.set}` : NAMES[r.slot], picture: still(r), tall: ["quiz", "answer", "guess"].includes(r.slot),
        cards: (CARDS[r.slot](p) || []).filter((c) => c?.q).map(({ q, name, number, set }) => ({ q, name, number, set }))
      };
    }).filter((x) => x.cards.length);
}

/** The last two days' posts. Empty when there are none or they can't be read. */
export async function loadDaily(now = Date.now()) {
  try {
    const db = createServiceClient(), since = new Date(now - 2 * 864e5).toISOString().slice(0, 10);
    const [rows, days] = await Promise.all([
      db.from("social_posts").select("day,slot,status,files,due_at").gte("day", since).eq("status", "posted"),
      db.from("social_days").select("day,payload").gte("day", since)
    ]);
    if (rows.error || days.error) { console.error("daily posts:", (rows.error || days.error).message); return []; }
    return dailyFrom(rows.data || [], days.data || []);
  } catch (err) { console.error("daily posts:", err?.message); return []; }
}
