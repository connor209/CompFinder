/**
 * TikTok and YouTube Shorts, through Buffer (developers.buffer.com). Neither
 * lets an app of our own post in public until it has been audited; Buffer's has.
 *
 * Same promise as meta.mjs: everything up to `sending()` can be done again, and
 * after it only a clear "it didn't go" from Buffer lets that platform be tried again.
 */
const API = "https://api.buffer.com", UPLOAD = "https://uploads.buffer.com/uploads/url";
const NOT_US = "Independent. Not affiliated with Nintendo, The Pokémon Company or eBay.";
/** Buffer turned these down before doing anything. Any other error might not have. */
const REFUSED = new Set(["UNAUTHENTICATED", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "BAD_USER_INPUT", "GRAPHQL_VALIDATION_FAILED", "RATE_LIMIT_EXCEEDED"]);
const no = (why) => Object.assign(new Error(why), { said: true });

/** The caption's first sentence, which is what the video is. YouTube refuses angle brackets. */
export const titleOf = (caption) => { const t = caption.replace(/[<>]/g, "").split(/[.?!](?:\s|$)/)[0].trim(); return t.length <= 100 ? t : `${t.slice(0, 99).replace(/\s+\S*$/, "")}…`; };
export const wordsFor = {
  tiktok: (caption) => ({ text: caption, metadata: { tiktok: { isBrandOrganic: true } } }), // TikTok's rule for posting about your own site
  youtube: (caption) => ({ text: `${caption.replace(/[<>]/g, "")}\n\n${NOT_US}`, metadata: { youtube: { title: titleOf(caption), categoryId: "24", type: "short", privacy: "public", madeForKids: false } } })
};

export function makeBuffer(key, { fetch: get = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  async function ask(url, body, headers = {}) {
    let res, j;
    try {
      res = await get(url, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
      j = await res.json();
    } catch (err) { throw new Error(`no answer from Buffer (${err?.name || "error"})`); }
    const e = j?.errors?.[0], why = e?.message || j?.error?.message || j?.error || j?.message;
    if (e || !res.ok) throw Object.assign(new Error(String(why || `HTTP ${res.status}`).slice(0, 300)), { said: e?.extensions?.code ? REFUSED.has(e.extensions.code) : res.status >= 400 && res.status < 500 });
    return j;
  }
  const gql = async (query, variables) => (await ask(API, { query, variables })).data;

  let found;
  /** { tiktok, youtube }: the account Buffer would post to, or undefined where none is connected. */
  async function who() {
    if (found) return found;
    const mine = [];
    for (const org of (await gql("{ account { organizations { id } } }")).account.organizations)
      for (const c of (await gql("query($org: OrganizationId!) { channels(input: { organizationId: $org }) { id name service isDisconnected isLocked isQueuePaused } }", { org: org.id })).channels) mine.push({ ...c, org: org.id });
    const one = (service) => {
      const all = mine.filter((c) => c.service === service);
      // More than one and we'd be choosing whose account to post on.
      if (all.length > 1) throw no(`Buffer has ${all.length} ${service} accounts connected (${all.map((c) => c.name).join(", ")}). Leave only Last Comp's`);
      return all[0];
    };
    return (found = { tiktok: one("tiktok"), youtube: one("youtube") });
  }

  const files = new Map();
  /** Buffer's own copy of the video, fetched once for both. */
  async function asset(org, url) {
    const had = `${org} ${url}`; if (files.has(had)) return files.get(had);
    let a = await ask(UPLOAD, { url, metadata: { filename: "last-comp.mp4", organizationId: org } }, { Prefer: "wait=60" });
    for (let i = 0; a?.status === "processing" && i < 8; i++) {
      await sleep(15000);
      a = (await gql("query($org: OrganizationId!, $ids: [AssetId!]!) { assets(input: { organizationId: $org, ids: $ids }) { edges { node { id status } } } }", { org, ids: [a.id] })).assets.edges[0]?.node;
    }
    if (a?.status !== "ready") throw no("Buffer couldn't take the video file");
    files.set(had, a.id); return a.id;
  }

  const send = (name) => async (_, slot, [url], caption, sending) => {
    const c = (await who())[name];
    if (!c) throw no("no account is connected in Buffer");
    if (c.isDisconnected) throw no("it has lost its connection. Reconnect it in Buffer, then try again");
    if (c.isLocked || c.isQueuePaused) throw no(`it is ${c.isLocked ? "locked" : "paused"} in Buffer`);
    const id = await asset(c.org, url), input = { channelId: c.id, schedulingType: "automatic", mode: "shareNow", assets: [{ video: { id } }], ...wordsFor[name](caption) };
    await sending();
    const { createPost: made } = await gql("mutation($input: CreatePostInput!) { createPost(input: $input) { __typename ... on PostActionSuccess { post { id } } ... on MutationError { message } } }", { input });
    if (["UnexpectedError", "RestProxyError"].includes(made?.__typename)) throw new Error(made.message);
    if (!made?.post) throw no(made?.message || "Buffer wouldn't take it");
    // Buffer says yes before the platform has. Few looks: a free account's month is 2,000 requests.
    for (const wait of [20, 20, 30, 30, 60, 60, 90, 90]) {
      await sleep(wait * 1000);
      const { post } = await gql("query($id: PostId!) { post(input: { id: $id }) { status externalLink error { message } } }", { id: made.post.id }).catch((err) => { if (err.said) throw new Error(err.message); return {}; });
      if (post?.status === "sent") return post.externalLink || made.post.id;
      if (post?.status === "error") throw no(post.error?.message || "it was refused, and Buffer didn't say why");
    }
    throw new Error("Buffer was still sending it after six minutes");
  };
  return { who, to: { tiktok: send("tiktok"), youtube: send("youtube") } };
}
