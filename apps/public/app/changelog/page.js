import { PageHead } from "../Brand";
import { CHANGELOG } from "@/lib/changelog";

/**
 * A public record of what has changed, and what was wrong.
 *
 * Linked from the footer beside the privacy and affiliate pages, because it
 * belongs with them: all three are the site saying what it is doing and why.
 */

export const metadata = {
  title: "What's changed",
  description:
    "Every change to Last Comp, newest first — new features, and the things we got wrong and fixed.",
  alternates: { canonical: "/changelog" }
};

function when(iso) {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export default function ChangelogPage() {
  return (
    <main>
      <PageHead title="What's changed">
          Newest first, mistakes included
      </PageHead>
      <div className="sheet narrow"><div className="screen">

        {CHANGELOG.map((entry, i) => (
          <details className="panel changes" key={entry.date} open={i === 0}>
            <summary><h2><time dateTime={entry.date}>{when(entry.date)}</time></h2></summary>
            <ul className="changelist">
              {entry.changes.map((c, j) => <li className="body" key={j}>{c}</li>)}
            </ul>
          </details>
        ))}
      </div></div>
    </main>
  );
}
