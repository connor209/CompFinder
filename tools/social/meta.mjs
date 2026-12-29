/**
 * Posting to Instagram and the Facebook Page. Takes the Page's own token, or a
 * system user's, which is swapped for the token of the one Page it was given.
 *
 * Everything up to the last call can be done again safely. The last call can't,
 * so `sending()` is awaited just before it: if we never hear back, that
 * platform is left as "not sure" and is never tried again by itself.
 */
const V = "v27.0", G = `https://graph.facebook.com/${V}`, UP = `https://rupload.facebook.com/video-upload/${V}`;
export const LABEL = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube Shorts" };
export const KIND = { comp: "feed", explainer: "feed", movers: "feed", top: "feed", video: "reel", guess: "reel", quiz: "story", answer: "story" };

export function makeMeta(given, { fetch: get = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let token = given;
  /** Throws with `.said` when Meta answered no, and without it when nobody answered. */
  async function ask(url, { method = "GET", body, headers = {}, scheme = "Bearer" } = {}) {
    const json = body && !(body instanceof Uint8Array);
    let res, j;
    try {
      res = await get(url, { method, body: json ? JSON.stringify(body) : body, headers: { Authorization: `${scheme} ${token}`, ...(json && { "Content-Type": "application/json" }), ...headers }, signal: AbortSignal.timeout(120000) });
      j = await res.json();
    } catch (err) { throw new Error(`no answer from Meta (${err?.name || "error"})`); }
    if (j?.error || !res.ok) throw Object.assign(new Error(String(j?.error?.error_user_msg || j?.error?.message || j?.debug_info?.message || `HTTP ${res.status}`).slice(0, 300)), { said: res.status < 500 });
    return j;
  }
  const post = (path, body) => ask(`${G}/${path}`, { method: "POST", body });
  const no = (why) => Object.assign(new Error(why), { said: true });

  /** The Page this token is for and the Instagram account linked to it. */
  async function who() {
    const about = "id,name,instagram_business_account{id,username}", all = await ask(`${G}/me/accounts?fields=${about},access_token&limit=50`).catch((err) => { if (err.said) return null; throw err; });
    // More than one and we'd be choosing whose Page to post on.
    if (all?.data?.length > 1) throw no(`the key covers ${all.data.length} Pages (${all.data.map((p) => p.name).join(", ")}). Give it Last Comp's Page only`);
    const mine = all?.data?.[0];
    if (mine?.access_token) token = mine.access_token;
    else if (all) throw no("the key hasn't been given a Page");
    const me = mine || await ask(`${G}/me?fields=${about}`);
    return { page: me.id, pageName: me.name, ig: me.instagram_business_account?.id || null, igName: me.instagram_business_account?.username || null };
  }

  async function ready(id) {
    for (let i = 0; i < 40; i++) {
      const { status_code: s, status } = await ask(`${G}/${id}?fields=status_code,status`);
      if (s === "FINISHED") return id;
      if (s === "ERROR" || s === "EXPIRED") throw no(`Instagram couldn't use the file: ${status || s}`);
      await sleep(i < 5 ? 3000 : 10000);
    }
    throw no("Instagram took too long over the file");
  }

  const to = {
    async instagram({ ig }, slot, files, caption, sending, alts) {
      if (!ig) throw no("no Instagram account is linked to the Page");
      const make = async (body) => ready((await post(`${ig}/media`, body)).id);
      // What the picture shows, for people who can't see it. If Instagram won't have it, the picture still goes.
      const picture = (n, body) => (alts?.[n] ? make({ ...body, alt_text: alts[n] }).catch((err) => { if (err.said) return make(body); throw err; }) : make(body));
      let id;
      if (KIND[slot] === "reel") id = await make({ media_type: "REELS", video_url: files[0], caption, share_to_feed: true });
      else if (KIND[slot] === "story") id = await make({ media_type: "STORIES", image_url: files[0] });
      else if (files.length === 1) id = await picture(0, { image_url: files[0], caption });
      else {
        const children = [];
        for (const [n, f] of files.entries()) children.push(await picture(n, { image_url: f, is_carousel_item: true }));
        id = await make({ media_type: "CAROUSEL", children: children.join(","), caption });
      }
      await sending();
      return (await post(`${ig}/media_publish`, { creation_id: id })).id;
    },
    async facebook({ page }, slot, files, caption, sending) {
      if (KIND[slot] === "reel") {
        const res = await get(files[0], { signal: AbortSignal.timeout(120000) });
        if (!res.ok) throw no("the video file couldn't be fetched");
        const bytes = new Uint8Array(await res.arrayBuffer()), { video_id } = await post(`${page}/video_reels`, { upload_phase: "start" });
        await ask(`${UP}/${video_id}`, { method: "POST", body: bytes, scheme: "OAuth", headers: { offset: "0", file_size: String(bytes.length), "Content-Type": "application/octet-stream" } });
        await sending();
        await post(`${page}/video_reels`, { upload_phase: "finish", video_id, video_state: "PUBLISHED", description: caption });
        return video_id;
      }
      const photos = [];
      for (const url of files) photos.push((await post(`${page}/photos`, { url, published: false })).id);
      await sending();
      if (KIND[slot] === "story") return (await post(`${page}/photo_stories`, { photo_id: photos[0] })).post_id;
      return (await post(`${page}/feed`, { message: caption, attached_media: photos.map((p) => ({ media_fbid: p })) })).id;
    }
  };
  return { who, to };
}

/**
 * The descriptions for a post about to go out, or none. Only if the day's saved
 * words are still this post's and there is one for every picture: a description
 * of another card is worse than none.
 */
export function altsFor(row, payload) {
  const a = payload?.alts?.[row.slot];
  return Array.isArray(a) && a.length === row.files.length && a.every((x) => typeof x === "string" && x) && payload.captions?.[row.slot] === row.caption ? a : null;
}

/**
 * One post to every platform in `to` that hasn't had it. `keep(results)` saves progress
 * and is awaited, so a run that dies leaves a true record. Returns { results, wrong }.
 */
export async function sendPost(to, who, row, keep) {
  const results = { ...(row.results || {}) }, wrong = [];
  for (const [name, send] of Object.entries(to)) {
    if (results[name]) continue;
    let sent = false;
    try {
      const id = await send(who, row.slot, row.files, row.caption, async () => { results[name] = { unsure: true }; await keep(results); sent = true; }, row.alts);
      results[name] = { ...(id?.reminder ? { id: String(id.id), reminder: true } : { id: String(id) }), at: new Date().toISOString() };
    } catch (err) {
      const label = LABEL[name];
      if (sent && !err.said) wrong.push(`${label}: ${err.message}. It may have gone up, so look before posting it by hand. I won't try it there again.`);
      else { delete results[name]; wrong.push(`${label}: ${err.message}`); }
    }
    await keep(results);
  }
  return { results, wrong };
}
