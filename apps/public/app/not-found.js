import Link from "next/link";
import { PageHead } from "./Brand";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main>
      <PageHead title="There’s nothing at this address">It may have moved, or the link had a typo. Look the card up in the box above instead.</PageHead>
      <div className="sheet"><div className="screen">
        <div className="keep"><Link className="link" href="/sets">Browse by set</Link><Link className="link" href="/market">What moved this week</Link></div>
      </div></div>
    </main>
  );
}
