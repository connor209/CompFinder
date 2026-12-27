/**
 * The Studio's password. It saves posts to our database and spends drawing
 * time, so it isn't open to whoever finds the address.
 *
 * STUDIO_PASSWORD unset means nobody gets in, never everybody. The cookie is
 * signed with the password, so changing the password signs every device out.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const COOKIE = "lc_studio";
export const LASTS = 60 * 60 * 24 * 30;
const password = () => process.env.STUDIO_PASSWORD || "";
export const studioReady = () => password().length >= 8;

const same = (a, b) => {
  // Hashed first, so lengths match and the compare gives nothing away.
  const h = (v) => createHmac("sha256", "lc").update(String(v)).digest();
  return timingSafeEqual(h(a), h(b));
};
const sign = (exp) => createHmac("sha256", password()).update(`studio.${exp}`).digest("hex");

export const passwordIs = (given) => studioReady() && same(given, password());
export const newPass = (now = Date.now()) => { const exp = Math.floor(now / 1000) + LASTS; return `${exp}.${sign(exp)}`; };
export function passOk(value, now = Date.now()) {
  if (!studioReady()) return false;
  const [exp, mac] = String(value || "").split(".");
  return /^\d{10}$/.test(exp || "") && Number(exp) > now / 1000 && !!mac && same(mac, sign(exp));
}

export async function signedIn() {
  return passOk((await cookies()).get(COOKIE)?.value);
}
/** null when allowed in, otherwise the answer to send back. */
export async function studioRefusal() {
  return (await signedIn()) ? null : NextResponse.json({ ok: false, error: "Sign in to the Studio again." }, { status: 401 });
}
