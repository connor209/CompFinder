import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthorizeUrl, ebayConfigured } from "@/lib/ebay";

/**
 * Kicks off the eBay "Connect account" OAuth flow: sets a short-lived,
 * httpOnly state cookie (CSRF guard) and redirects the user to eBay's consent
 * screen. eBay sends them back to /api/ebay/callback.
 */
export async function GET(request) {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));

  if (!ebayConfigured()) {
    return NextResponse.redirect(new URL("/settings?ebay=notconfigured", request.url));
  }

  const state = crypto.randomUUID();
  // ?messages=1 also asks to read and answer buyers' messages. Reconnecting for
  // any other reason keeps that if it was already allowed.
  let messages = new URL(request.url).searchParams.get("messages") === "1";
  if (!messages) {
    const { data } = await createAdminClient().from("ebay_accounts").select("message_scope").eq("user_id", user.id).maybeSingle();
    messages = data?.message_scope === true;
  }
  const res = NextResponse.redirect(getAuthorizeUrl(state, { messages }));
  res.cookies.set("ebay_oauth_messages", messages ? "1" : "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 600 });
  res.cookies.set("ebay_oauth_state", state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600
  });
  return res;
}
