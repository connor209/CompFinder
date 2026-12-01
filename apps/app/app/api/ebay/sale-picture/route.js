import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getValidUserAccessToken, fetchItemPictures } from "@/lib/ebay";

/**
 * The pictures of a SOLD listing: anybody's, ended within eBay's 90 days.
 *
 * For CardCropper's Price batches page, which shows the sale selected in a
 * card's sales beside our own scan. SoldComps sends no picture with a sale,
 * and reading the listing's eBay page from a desktop app meets eBay's bot
 * check. GetItem with the account's own eBay token answers for any item id,
 * ended ones included, so this asks eBay properly.
 *
 * Read-only and one item a call, and unlike /api/ebay/pictures it is not
 * guarded to our own listings: these are other sellers' sales by design. It
 * spends one Trading call a click, against a daily allowance in the
 * thousands.
 *
 * GET /api/ebay/sale-picture?itemId=1234567890
 *   → { ok, itemId, picture, pictures }   picture: the first, or null
 */
export async function GET(request) {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false, error: "Not signed in.", isAuthError: true }, { status: 401 });

  const itemId = String(new URL(request.url).searchParams.get("itemId") || "").replace(/[^0-9]/g, "");
  if (!itemId || itemId.length > 20) return NextResponse.json({ ok: false, error: "Missing item id." }, { status: 400 });

  try {
    const token = await getValidUserAccessToken(createAdminClient(), user.id);
    if (!token) return NextResponse.json({ ok: false, error: "eBay account not connected." }, { status: 400 });
    const { pictures } = await fetchItemPictures(token, itemId);
    return NextResponse.json({ ok: true, itemId, picture: pictures[0] || null, pictures });
  } catch (err) {
    return NextResponse.json({ ok: false, itemId, error: err?.message || "eBay picture fetch failed." }, { status: 502 });
  }
}
