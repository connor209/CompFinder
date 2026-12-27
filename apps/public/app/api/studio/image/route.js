import { NextResponse } from "next/server";
import { studioRefusal } from "@/lib/studio/gate";
import { resolvePost } from "@/lib/studio/resolve";
import { SHAPES } from "@/lib/studio/post";
import { drawPost } from "../../../p/draw";

/** The preview: a post that hasn't been saved, drawn exactly as it will be. */
export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request) {
  const no = await studioRefusal();
  if (no) return no;
  try {
    const body = await request.json();
    const post = await resolvePost(body.post);
    if (!post) return NextResponse.json({ ok: false, error: "The card list isn't ready yet." }, { status: 503 });
    const png = await drawPost(post, Object.hasOwn(SHAPES, body.shape) ? body.shape : "portrait", Number(body.page) || 1);
    return new Response(png, { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("studio image:", err);
    return NextResponse.json({ ok: false, error: "That picture wouldn't draw. Try again." }, { status: 500 });
  }
}
