import Link from "next/link";
import { articlePath, inline } from "@/lib/articles";

export function Words({ children }) {
  return inline(children).map((t, i) => t.href ? <Link className="link" key={i} href={t.href} prefetch={false}>{t.text}</Link> : t.bold ? <b key={i}>{t.text}</b> : t.text);
}

/** Part of a card, enlarged. `at` is how far across and down it sits, in per cent. */
function Look({ image, at, scale, says }) {
  return (
    <figure>
      <span role="img" aria-label={says} style={{ backgroundImage: `url(${image})`, backgroundSize: `${scale * 100}%`, backgroundPosition: `${at[0]}% ${at[1]}%` }} />
      <figcaption>{says}</figcaption>
    </figure>
  );
}

export function Block({ b }) {
  if (typeof b === "string") return <p><Words>{b}</Words></p>;
  if (b.h) return <h2>{b.h}</h2>;
  if (b.list) return <ul>{b.list.map((t) => <li key={t}><Words>{t}</Words></li>)}</ul>;
  if (b.looks) return <div className="looks">{b.looks.map((l) => <Look key={l.says} {...l} />)}</div>;
  return (
    <table>
      <thead><tr>{b.table.head.map((t) => <th key={t} scope="col">{t}</th>)}</tr></thead>
      <tbody>{b.table.rows.map((r) => <tr key={r[0]}>{r.map((t, i) => i ? <td key={i}><Words>{t}</Words></td> : <th key={i} scope="row"><Words>{t}</Words></th>)}</tr>)}</tbody>
    </table>
  );
}

/** "Read about this", on a card or a set page. Nothing when there is nothing. */
export function ReadAbout({ articles }) {
  return articles.length > 0 && <p className="body">{articles.slice(0, 2).map((a) => <Link className="link next" key={a.slug} href={articlePath(a)} prefetch={false}>Read: {a.title}</Link>)}</p>;
}
