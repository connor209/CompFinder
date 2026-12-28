"use client";
import { useMemo, useState } from "react";
import { longDate } from "@/lib/market/format";
import { BUSY, DAILY_LIMIT, ERAS, EVERY, FLOORS, PER_SETS, costOf } from "@/lib/studio/builds";

const n = (v) => v.toLocaleString("en-GB");
const cards = (v) => `${n(v)} card${v === 1 ? "" : "s"}`;
const eraName = (k) => ERAS.find(([e]) => e === k)?.[1];

export default function Builds({ first }) {
  const [data, setData] = useState(first);
  const [eras, setEras] = useState([]);
  const [sets, setSets] = useState([]);
  const [floor, setFloor] = useState(500);
  const [per, setPer] = useState(0);
  const [repeat, setRepeat] = useState("weekly");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(null);
  const [said, setSaid] = useState("");

  const counted = useMemo(() => {
    const i = FLOORS.indexOf(floor);
    return (data.sets || []).filter((s) => eras.includes(EVERY) || eras.includes(s.era) || sets.includes(s.slug)).reduce((t, s) => t + (per ? Math.min(per, s.n[i]) : s.n[i]), 0);
  }, [data, eras, sets, floor, per]);
  if (data.error) return <p className="says">{data.error}</p>;

  const send = async (method, query, body) => {
    setBusy(true); setSaid("");
    const go = (m, q = "", b) => fetch(`/api/studio/builds${q}`, { method: m, ...(b ? { headers: { "content-type": "application/json" }, body: JSON.stringify(b) } : {}) }).then((x) => x.json()).catch(() => ({ error: "Can't reach the site. Check your connection." }));
    const r = await go(method, query, body);
    const now = r.ok ? await go("GET") : r;
    if (now.ok) setData(now); else setSaid(now.error);
    setBusy(false); setSure(null);
    return !!r.ok;
  };
  const start = async (e) => {
    e.preventDefault();
    if (await send("POST", "", { eras, sets, min_pence: floor, per_set: per || null, repeat })) { setEras([]); setSets([]); }
  };
  const flip = (list, set, k) => set(list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
  const every = eras.includes(EVERY), cost = costOf(counted, repeat);
  // What is left for builds once the fastest sellers have had theirs.
  const room = (DAILY_LIMIT - BUSY) * 7, weekly = data.builds.filter((b) => b.repeat === "weekly" && !b.paused).reduce((t, b) => t + b.cards, 0);
  const load = weekly + (repeat === "weekly" ? counted : 0);

  return (
    <div className="builds">
      <p className="says">A build keeps eBay prices for the cards you choose, looked up a few hundred a morning.</p>
      <p className="micro">Up to {DAILY_LIMIT} lookups a day: the {BUSY} fastest sellers first, then your builds in turn, then the most expensive cards of every other set. {n(data.today.used)} used today. {cards(data.kept)} {data.kept === 1 ? "has" : "have"} an eBay price so far.</p>
      {said && <p className="caveat" role="alert">{said}</p>}

      {data.builds.map((b) => {
        const c = costOf(b.cards, b.repeat), all = b.cards > 0 && b.done >= b.cards;
        return (
          <section key={b.id} className="buildrow">
            <h2>{b.name}</h2>
            <p className="micro">£{b.min_pence / 100} and over{b.per_set ? `, the ${b.per_set} most expensive of each set` : ""} · {b.repeat === "weekly" ? `every week, about ${n(c.month)} lookups a month` : "once"} · started {longDate(b.created_at.slice(0, 10))}</p>
            <progress max={b.cards || 1} value={b.done} aria-label={`${b.name}: ${b.done} of ${b.cards} looked up`} />
            <p><b>{b.paused ? "Paused. " : all ? (b.repeat === "weekly" ? "Up to date. " : "Finished. ") : ""}{n(b.done)} of {cards(b.cards)} looked up{b.repeat === "weekly" ? " this week" : ""}</b>{b.done > 0 && `, ${n(b.priced)} with enough sales for a price`}{b.failed > 0 && `. ${n(b.failed)} didn’t answer and will be tried again`}.</p>
            {b.repeat === "weekly" && <p className="micro">{b.eras.length > 0 && `New ${b.eras.includes(EVERY) ? "" : `${b.eras.map(eraName).join(" and ")} `}sets join by themselves.`}</p>}
            <div className="keep">
              <button type="button" className="link" disabled={busy} onClick={() => send("PATCH", `?id=${b.id}&paused=${b.paused ? 0 : 1}`)}>{b.paused ? "Carry on" : "Pause"}</button>
              {sure === b.id ? <><button type="button" className="link" disabled={busy} onClick={() => send("DELETE", `?id=${b.id}`)}>Delete it: the prices it found are kept</button><button type="button" className="link quiet" onClick={() => setSure(null)}>Keep it</button></>
                : <button type="button" className="link quiet" onClick={() => setSure(b.id)}>Delete</button>}
            </div>
          </section>
        );
      })}

      <h2>Start a build</h2>
      <form className="filters" onSubmit={start}>
        <fieldset className="full ticks">
          <legend>Eras</legend>
          <label><input type="checkbox" checked={every} onChange={() => { setEras(every ? [] : [EVERY]); setSets([]); }} />Every set</label>
          {!every && ERAS.map(([k, label]) => <label key={k}><input type="checkbox" checked={eras.includes(k)} onChange={() => flip(eras, setEras, k)} />{label}</label>)}
        </fieldset>
        {!every && <label className="full">Or single sets
          <select value="" onChange={(e) => e.target.value && flip(sets, setSets, e.target.value)}><option value="">Add a set</option>{data.sets.filter((s) => !sets.includes(s.slug) && !eras.includes(s.era)).map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}</select>
        </label>}
        {sets.length > 0 && <p className="full micro">{sets.map((k) => <button key={k} type="button" className="link" style={{ marginRight: 14 }} onClick={() => flip(sets, setSets, k)}>{data.sets.find((s) => s.slug === k)?.name}, take off</button>)}</p>}
        <label>Cards worth<select value={floor} onChange={(e) => setFloor(Number(e.target.value))}>{FLOORS.map((f) => <option key={f} value={f}>£{f / 100} and over</option>)}</select></label>
        <label>From each set<select value={per} onChange={(e) => setPer(Number(e.target.value))}><option value={0}>All of them</option>{PER_SETS.map((k) => <option key={k} value={k}>The {k} most expensive</option>)}</select></label>
        <label>How often<select value={repeat} onChange={(e) => setRepeat(e.target.value)}><option value="weekly">Every week</option><option value="once">Once</option></select></label>
        {(eras.length > 0 || sets.length > 0) && (
          <div className="notice full" style={{ marginTop: 0 }}>
            <p style={{ margin: 0 }}>{cards(counted)}, so {n(cost.pass)} lookups{cost.month ? ` each time and about ${n(cost.month)} a month` : ""}. The first pass takes about {cost.days} day{cost.days === 1 ? "" : "s"}{data.builds.some((b) => !b.paused && b.done < b.cards) ? ", or longer while another build is running" : ""}.</p>
            {repeat === "weekly" && load > room && <p className="caveat">That is more than fits in a week. With what is already running, each card would come round about every {Math.ceil((load / room) * 7)} days.</p>}
          </div>
        )}
        <button className="btn" disabled={busy || !counted}>{busy ? "Saving…" : "Start this build"}</button>
        <p className="full micro">It starts with the next morning run, at about 6:40 UTC, and carries on by itself. Cardmarket decides which cards are worth enough; eBay gives the prices.</p>
      </form>
    </div>
  );
}
