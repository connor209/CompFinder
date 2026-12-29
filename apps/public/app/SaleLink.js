import { epnLink, relFor } from "@compfinder/core/epn.js";

/** SoldComps hands these addresses back, so only an eBay one becomes a link. */
const EBAY = /^https:\/\/([a-z0-9-]+\.)*ebay\.(co\.uk|com)\//i;
export const hasListing = (sale) => EBAY.test(sale?.url || "");

/**
 * One past sale, as a link to the listing it came from, tagged like every other
 * eBay link here. A sale with no address stays a plain row. Whatever page draws
 * these needs an AdNote above them.
 */
export default function SaleLink({ sale, customId, className, children }) {
  if (!hasListing(sale)) return <div className={className}>{children}</div>;
  return (
    <a className={className} href={epnLink(sale.url, { customId })} target="_blank" rel={relFor(sale.url, "noopener noreferrer")}>
      {children}
    </a>
  );
}
