import { NextResponse } from "next/server";
import { studioRefusal } from "@/lib/studio/gate";
import { addBuild, deleteBuild, loadBuilds, pauseBuild } from "@/lib/studio/builds-store";

/** Price builds. This only files them: the morning job does the looking up. */
const answer = (res) => NextResponse.json(res.error ? { ok: false, error: res.error } : { ok: true, ...res }, { status: res.error ? 503 : 200 });
const idOf = (request) => { const id = request.nextUrl.searchParams.get("id") || ""; return /^[0-9a-f-]{36}$/.test(id) ? id : null; };
const which = () => NextResponse.json({ ok: false, error: "Which build?" }, { status: 400 });

export async function GET() {
  const no = await studioRefusal();
  if (no) return no;
  return answer(await loadBuilds());
}
export async function POST(request) {
  const no = await studioRefusal();
  if (no) return no;
  return answer(await addBuild(await request.json().catch(() => null)));
}
export async function PATCH(request) {
  const no = await studioRefusal();
  if (no) return no;
  const id = idOf(request);
  return id ? answer(await pauseBuild(id, request.nextUrl.searchParams.get("paused") === "1")) : which();
}
export async function DELETE(request) {
  const no = await studioRefusal();
  if (no) return no;
  const id = idOf(request);
  return id ? answer(await deleteBuild(id)) : which();
}
