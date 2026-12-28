/** What the set pages would say, off the prices we hold. Reads only. */
import { MIN_RANKED, TOP, setBoard } from "../../apps/public/lib/set-board.js";

export async function setReport({ keyset }, show = []) {
  const items = (await keyset("post_items", "id,q,name,number,set_slug,set_name,rarity,image,released,pence", "kind=eq.card&lang=eq.en&q=not.is.null", "id")).map((r) => ({ ...r, id: Number(r.id) }));
  const looks = new Map((await keyset("sold_cards", "id,pence,used,uk_pence,uk_used,looked_at,sold_sales(count)", "", "id")).map((r) => [Number(r.id), { ...r, kept: r.sold_sales?.[0]?.count ?? null }]));
  const boards = [...Map.groupBy(items.filter((x) => x.set_slug), (x) => x.set_slug)].map(([slug, xs]) => ({ slug, name: xs[0].set_name, cards: xs.length, ...setBoard(xs, looks) }));
  const n = (f) => boards.filter(f).length;
  console.log(`\nset pages: ${boards.length} sets · ${n((b) => b.top.length === TOP)} with a full ${TOP} · ${n((b) => b.top.length >= MIN_RANKED)} with ${MIN_RANKED} or more · ${n((b) => !b.top.length)} with none · ${n((b) => b.waitingCount)} with a card waiting`);
  for (const b of boards.sort((a, z) => z.totalPence - a.totalPence)) console.log(`  ${b.slug.padEnd(44)} ${String(b.top.length).padStart(3)} ranked ${String(b.waitingCount).padStart(4)} waiting of ${String(b.cards).padStart(4)}  ${b.from || ""} to ${b.to || ""}`);
  for (const b of boards.filter((x) => show.includes(x.slug))) {
    console.log(`\n${b.name}`);
    for (const c of b.top) console.log(`  £${(c.pence / 100).toFixed(2).padStart(9)} ${String(c.used).padStart(4)} sales  guide £${(c.guidePence / 100).toFixed(2).padStart(9)}  ${c.name} ${c.number} ${c.image ? "" : "(no picture)"}`);
    for (const c of b.waiting) console.log(`    waiting, guide £${(c.guidePence / 100).toFixed(2)}  ${c.name} ${c.number} ${JSON.stringify(looks.get(c.id) || null)}`);
  }
  const odd = boards.flatMap((b) => b.top.slice(0, 5).map((c) => ({ ...c, set: b.slug }))).filter((c) => c.pence > c.guidePence * 3).sort((a, z) => z.pence / z.guidePence - a.pence / a.guidePence);
  console.log(`\n${odd.length} cards in a set's first five sell for over three times their guide:`);
  for (const c of odd.slice(0, 60)) console.log(`  ×${(c.pence / c.guidePence).toFixed(1).padStart(5)}  £${(c.pence / 100).toFixed(2)} on ${c.used}, guide £${(c.guidePence / 100).toFixed(2)}  ${c.name} ${c.number}  ${c.set}`);
}
