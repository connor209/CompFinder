import { NextResponse } from "next/server";
import { studioRefusal } from "@/lib/studio/gate";
import { resolvePost } from "@/lib/studio/resolve";
import { codeFrom, isCode, problems } from "@/lib/studio/post";
import { deletePost, savePost } from "@/lib/studio/store";

const bad = (error, status = 400) => NextResponse.json({ ok: false, error }, { status });

/** Save a post, which is what gives it a web address. */
export async function POST(request) {
  const no = await studioRefusal();
  if (no) return no;
  const body = await request.json().catch(() => null);
  if (!body) return bad("Nothing arrived to save.");
  const post = await resolvePost(body.post);
  if (!post) return bad("The card list isn't ready yet.", 503);
  const { lost } = post;
  delete post.lost;
  if (lost) return bad(`${lost} on this post ${lost === 1 ? "has" : "have"} no price today. Take ${lost === 1 ? "it" : "them"} off first.`);
  const { stop } = problems(post);
  if (stop.length) return bad(stop.join(" "));
  const wanted = isCode(body.post.code) ? body.post.code : codeFrom(post.title);
  if (!isCode(wanted)) return bad("Give it a web address: letters, numbers and dashes.");
  try {
    const res = await savePost(post, wanted, isCode(body.replace) ? body.replace : null);
    return res.ok ? NextResponse.json({ ok: true, post: { ...post, code: res.code } }) : bad(res.error, 503);
  } catch (err) {
    console.error("studio save:", err);
    return bad("That didn't save. Try again in a moment.", 503);
  }
}

export async function DELETE(request) {
  const no = await studioRefusal();
  if (no) return no;
  const code = request.nextUrl.searchParams.get("code");
  if (!isCode(code)) return bad("Which post?");
  try {
    const res = await deletePost(code);
    return res.ok ? NextResponse.json(res) : bad(res.error, 503);
  } catch { return bad("That didn't delete. Try again in a moment.", 503); }
}
