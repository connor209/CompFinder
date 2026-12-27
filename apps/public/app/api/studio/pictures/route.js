import { NextResponse } from "next/server";
import { studioRefusal } from "@/lib/studio/gate";
import { addPicture, loadPictures, lookAt, removePicture } from "@/lib/studio/pictures-store";

/** Pictures added by hand: what needs one, a look at a pasted link, and saving it. */
const answer = (res) => NextResponse.json(res.error ? { ok: false, error: res.error } : { ok: true, ...res }, { status: res.error ? 400 : 200 });
const idOf = (v) => { const n = Number(v); return Number.isSafeInteger(n) && n > 0 ? n : null; };
const which = () => answer({ error: "Which card?" });

export async function GET(request) {
  const no = await studioRefusal();
  if (no) return no;
  const p = Object.fromEntries(request.nextUrl.searchParams);
  return answer(await loadPictures({ kind: p.kind, lang: p.lang, q: (p.q || "").slice(0, 60), all: p.all === "1", page: Math.min(500, Math.max(1, parseInt(p.page, 10) || 1)) }));
}
export async function POST(request) {
  const no = await studioRefusal();
  if (no) return no;
  const body = await request.json().catch(() => null), id = idOf(body?.id);
  if (body?.look) return answer(await lookAt(body.link));
  return id ? answer(await addPicture(id, body.link)) : which();
}
export async function DELETE(request) {
  const no = await studioRefusal();
  if (no) return no;
  const id = idOf(request.nextUrl.searchParams.get("id"));
  return id ? answer(await removePicture(id)) : which();
}
