import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";
import { clientIp } from "@/lib/client-ip";
import { clientNetwork } from "@/lib/turnstile";
import { COOKIE, LASTS, newPass, passwordIs, studioReady } from "@/lib/studio/gate";

// One network gets ten goes an hour, and everybody together a hundred.
const TRIES = 10, ALL_TRIES = 100;

export async function POST(request) {
  if (!studioReady()) return NextResponse.json({ ok: false, error: "The Studio has no password set yet." }, { status: 503 });
  const body = await request.json().catch(() => ({}));
  const hour = new Date();
  hour.setMinutes(0, 0, 0);
  // Counted beside the price limiter, under its own name. No count, no try:
  // this is the one place where failing open would mean unlimited guesses.
  let count = null;
  try {
    const db = createServiceClient();
    const [one, all] = await Promise.all([`studio:${clientNetwork(clientIp(request))}`, "studio:all"].map((p_ip) => db.rpc("bump_rate_limit", { p_ip, p_window: hour.toISOString() })));
    if (!one.error && !all.error) count = Number(all.data) > ALL_TRIES ? TRIES + 1 : Number(one.data);
  } catch { /* handled below */ }
  if (count == null) return NextResponse.json({ ok: false, error: "Can't sign you in just now. Try again in a minute." }, { status: 503 });
  if (count > TRIES) return NextResponse.json({ ok: false, error: "Too many tries. Leave it an hour." }, { status: 429 });
  if (!passwordIs(typeof body.password === "string" ? body.password : "")) return NextResponse.json({ ok: false, error: "That isn't the password." }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, newPass(), { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production" && request.nextUrl.hostname !== "localhost", path: "/", maxAge: LASTS });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
