"use client";
import { useState } from "react";
import Link from "next/link";
import { longDate } from "@/lib/market/format";
import { FORMATS, formatOf, pagesOf, picturePath } from "@/lib/studio/post";
import { Outbox } from "./words";

export default function Saved({ posts, site }) {
  const [list, setList] = useState(posts);
  const [open, setOpen] = useState(null);
  const [sure, setSure] = useState(null);
  const [said, setSaid] = useState("");
  if (!list) return <p className="says">Saved posts can&rsquo;t be read. If this is new, run migration 053.</p>;
  if (!list.length) return <p className="says">Nothing saved yet. Posts you make are kept here with their pictures and words.</p>;
  const remove = async (code) => {
    const r = await fetch(`/api/studio/posts?code=${code}`, { method: "DELETE" }).then((x) => x.json()).catch(() => ({ error: "Can't reach the site." }));
    if (r.ok) setList(list.filter((p) => p.code !== code)); else setSaid(r.error);
    setSure(null);
  };
  return (
    <div className="saved">
      {said && <p className="caveat" role="alert">{said}</p>}
      {list.map((p) => (
        <section key={p.code} className="savedrow" data-open={open === p.code || undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={picturePath(p)} alt="" loading="lazy" width="1080" height="1350" />
          <div>
            <h2>{p.title}</h2>
            <p className="micro">{longDate(p.asOf)} · {formatOf(p) !== "grid" && `${FORMATS[p.format].label} · `}{p.items.length} on it{pagesOf(p).length > 1 && ` over ${pagesOf(p).length} pictures`} · lastcomp.co.uk/p/{p.code}</p>
            {p.feedAt && <p className="micro">Goes to your scheduler {new Date(p.feedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" })}</p>}
            <div className="keep">
              <button type="button" className="btn" aria-expanded={open === p.code} onClick={() => setOpen(open === p.code ? null : p.code)}>{open === p.code ? "Close" : "Pictures and words"}</button>
              <Link className="link" href={`/studio?edit=${p.code}`}>Edit</Link>
              <Link className="link" href={`/p/${p.code}`}>See its page</Link>
              {sure === p.code ? <><button type="button" className="link" onClick={() => remove(p.code)}>Delete it: its link will stop working</button><button type="button" className="link quiet" onClick={() => setSure(null)}>Keep it</button></>
                : <button type="button" className="link quiet" onClick={() => setSure(p.code)}>Delete</button>}
            </div>
          </div>
          {open === p.code && <Outbox post={p} site={site} />}
        </section>
      ))}
    </div>
  );
}
