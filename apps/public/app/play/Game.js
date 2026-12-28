"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CardArt } from "../ui";
import { cardPath, longDate, money } from "@/lib/market/format";
import { ROUNDS, addPick, clean, londonDay, picksFor, readPlay, scoreOf, shareText, timesMore, verdictFor, winner, writePlay } from "@/lib/play";

/**
 * One day's five pairs. Nothing is sent anywhere: the prices came with the
 * page (and aren't shown until you've picked), and the score is this device's.
 */
export default function Game({ game, link }) {
  const [saved, setSaved] = useState(() => clean(null));
  const [picks, setPicks] = useState([]);
  const [at, setAt] = useState(0);
  const [kept, setKept] = useState(true);
  const [newer, setNewer] = useState(false);
  const over = at >= ROUNDS;
  const heading = useRef(null), next = useRef(null), moved = useRef(false);

  // Back where they left off, including straight to the result.
  useEffect(() => { const s = readPlay(); const mine = picksFor(s, game.day); setSaved(s); setPicks(mine); setAt(mine.length); }, [game.day]);
  // A tab left open overnight still has yesterday's.
  useEffect(() => {
    const look = () => setNewer(londonDay() > game.day);
    look(); document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [game.day]);
  // The button that was pressed has gone, so say where to carry on from.
  useEffect(() => { if (moved.current) heading.current?.focus(); }, [at]);
  useEffect(() => { if (moved.current && picks.length > at) next.current?.focus(); }, [picks.length, at]);

  const pick = (i) => {
    moved.current = true;
    // Read again: another tab may have got further, or have a newer day's game.
    const now = readPlay(), theirs = picksFor(now, game.day);
    if (theirs.length > picks.length) { setSaved(now); setPicks(theirs); setAt(theirs.length); return; }
    setPicks([...picks, i]);
    if (now.day > game.day) return;
    const s = addPick({ ...now, day: game.day, picks }, game.day, i);
    setSaved(s); setKept(writePlay(s));
  };
  const go = () => { moved.current = true; setAt(at + 1); };

  return (
    <>
      {newer && <p className="notice pl-new">There&rsquo;s a new game today. <a className="link" href="/play">Play it</a></p>}
      {over ? <Result game={game} picks={picks} saved={saved} kept={kept} link={link} heading={heading} />
        : <Round game={game} at={at} picked={picks[at]} score={scoreOf(game, picks)} onPick={pick} onNext={go} heading={heading} next={next} />}
    </>
  );
}

function Round({ game, at, picked, score, onPick, onNext, heading, next }) {
  const pair = game.rounds[at], best = winner(pair), done = picked != null, after = game.rounds[at + 1];
  return (
    <section className="play">
      <p className="micro">Pair {at + 1} of {ROUNDS}{at > 0 || done ? `, ${score} right so far` : `, ${longDate(game.day)}`}</p>
      <h2 ref={heading} tabIndex={-1} id="pl-ask">Which one sells for more?</h2>
      <div className="pl-pair" role="group" aria-labelledby="pl-ask">
        {pair.map((c, i) => {
          const what = <><CardArt src={c.image} alt="" big key={c.id} /><b>{c.name}</b><span>{[c.number, c.set].filter(Boolean).join(" · ")}</span></>;
          return done ? (
            <div className="pl-card" key={c.id}>
              {what}
              <span className="pl-price">{i === best ? <b className="block">{money(c.pence)}</b> : <b>{money(c.pence)}</b>}</span>
              <span>{c.used} UK sales{i === picked ? <>. <b>Your pick</b></> : null}</span>
            </div>
          ) : <button type="button" className="pl-card" key={c.id} onClick={() => onPick(i)}>{what}</button>;
        })}
      </div>
      {/* Always there, so a screen reader hears it change. */}
      <p className="says" role="status">{done && <>{picked === best ? "Right." : "Nope."} {pair[best].name} sells for {timesMore(pair)} times as much.</>}</p>
      {done && <button type="button" className="cta pl-next" ref={next} onClick={onNext}>{after ? "Next pair" : "See how you did"}</button>}
      {/* The next two pictures, fetched while they read this answer. */}
      {done && after && <div hidden>{after.map((c) => <CardArt src={c.image} alt="" big key={c.id} />)}</div>}
      <noscript><p className="says">The game needs JavaScript switched on.</p></noscript>
    </section>
  );
}

function Result({ game, picks, saved, kept, link, heading }) {
  const score = scoreOf(game, picks), streak = saved.last === game.day ? saved.streak : 0;
  return (
    <section className="play">
      <p className="micro">{longDate(game.day)}</p>
      <h2 ref={heading} tabIndex={-1}>You got <b className="block">{score}/{ROUNDS}</b></h2>
      <p className="says">{verdictFor(score)}</p>
      <p className="body">
        {streak > 1 ? <><b>{streak} days in a row.</b> {saved.best > streak ? `Your best is ${saved.best}. ` : "That\u2019s your best yet. "}</> : null}
        {kept ? "Next one tomorrow, from midnight UK time." : "Next one tomorrow. Your browser won\u2019t let us keep your score, so it goes when you leave."}
      </p>
      <Share text={shareText(game.day, score, streak)} link={link} />
      <h2 className="pl-again">Today&rsquo;s five</h2>
      <p className="micro">Tap a card to see the sales behind its price.</p>
      <ol className="pl-list">
        {game.rounds.map((r, i) => (
          <li key={r[0].id}>
            <p className="micro">{picks[i] === winner(r) ? "You got this one" : "You missed this one"}</p>
            {r.map((c, j) => <Link className="ln" key={c.id} prefetch={false} href={cardPath(c.q)}><span>{c.name} {c.number}</span>{j === winner(r) ? <b>{money(c.pence)}</b> : <span>{money(c.pence)}</span>}</Link>)}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The share sheet on a phone, the clipboard anywhere else: a pointer test, for the reason in ShareButton.js. */
function Share({ text, link }) {
  const [phone, setPhone] = useState(false), [state, setState] = useState("");
  useEffect(() => setPhone(!!navigator.share && window.matchMedia("(pointer: coarse)").matches), []);
  const send = async () => {
    try {
      if (phone) { await navigator.share({ text, url: link }); return; }
      await navigator.clipboard.writeText(`${text}\n${link}`);
      setState("copied");
      setTimeout(() => setState(""), 2400);
    } catch (err) { if (err?.name !== "AbortError") setState("failed"); }
  };
  return (
    <div className="pl-share">
      <button type="button" className="cta" onClick={send}>{phone ? "Share your score" : "Copy your score"}</button>
      <p className="micro" role="status">{state === "copied" ? "Copied. Paste it wherever you like." : state === "failed" ? <>That didn&rsquo;t work. Copy this instead: {text} {link}</> : text}</p>
    </div>
  );
}
