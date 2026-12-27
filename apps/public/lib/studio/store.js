/** Saved posts: the only file that names studio_posts (migration 053). Server only. */
import { createServiceClient } from "../supabase.js";
import { isCode } from "./post.js";

const PENDING = "Posts can't be saved until migration 053 has been run.";
const missing = (error) => /PGRST205|42P01|does not exist|could not find the table/i.test(`${error?.code} ${error?.message}`);
const say = (error) => (missing(error) ? PENDING : "That didn't save. Try again in a moment.");
const shape = (r) => ({ ...r.payload, code: r.code, createdAt: r.created_at, updatedAt: r.updated_at });

export async function readPost(code) {
  if (!isCode(code)) return null;
  try {
    const { data, error } = await createServiceClient().from("studio_posts").select("code,payload,created_at,updated_at").eq("code", code).maybeSingle();
    if (error && !missing(error)) console.error("studio post:", error.message);
    return data ? shape(data) : null;
  } catch (err) { console.error("studio post:", err?.message); return null; }
}

/** Newest first, or null when they can't be read. */
export async function listPosts(limit = 24) {
  try {
    const { data, error } = await createServiceClient().from("studio_posts").select("code,payload,created_at,updated_at").order("created_at", { ascending: false }).limit(limit);
    if (error) { if (!missing(error)) console.error("studio posts:", error.message); return null; }
    return (data || []).map(shape);
  } catch (err) { console.error("studio posts:", err?.message); return null; }
}

/**
 * Save under a code nobody else has: "gengar", then "gengar-2". An address
 * already printed on a picture never comes to mean a different post, so an
 * existing one only changes when `replace` names it.
 */
export async function savePost(post, wanted, replace = null) {
  const db = createServiceClient();
  const { code: _code, createdAt: _c, updatedAt: _u, ...payload } = post;
  const updated_at = new Date().toISOString();
  if (replace) {
    const { data, error } = await db.from("studio_posts").update({ payload, updated_at }).eq("code", replace).select("code");
    if (error) return { ok: false, error: say(error) };
    return data?.length ? { ok: true, code: replace } : { ok: false, error: "That post has been deleted. Save it as a new one." };
  }
  for (let n = 1; n <= 40; n++) {
    const code = n === 1 ? wanted : `${wanted.slice(0, 28).replace(/-+$/, "")}-${n}`;
    const { error } = await db.from("studio_posts").insert({ code, payload, updated_at });
    if (!error) return { ok: true, code };
    if (error.code !== "23505") { console.error("studio save:", error.message); return { ok: false, error: say(error) }; }
  }
  return { ok: false, error: "Choose a different web address: there are too many like that one." };
}

export async function deletePost(code) {
  const { error } = await createServiceClient().from("studio_posts").delete().eq("code", code);
  return error ? { ok: false, error: say(error) } : { ok: true };
}
