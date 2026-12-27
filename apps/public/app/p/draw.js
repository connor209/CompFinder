import { ImageResponse } from "next/og";
import { OG, OG_FACE, ogFonts } from "@/lib/og";
import { fit } from "@/lib/share-card";
import { longDate, money } from "@/lib/market/format";
import { SHAPES, basisLine, layout, linkFor, pagesOf, pictureName, underLine } from "@/lib/studio/post";
import { loadArt } from "@/lib/studio/art";
import { qrPath } from "@/lib/qr";
import { Lockup, Mark } from "../Brand";

/**
 * The one renderer for a Studio post: the preview, the saved picture and what
 * a link to the post unfurls as. Buffered, because Satori throws while the
 * response is streaming, past any catch.
 */
const LEAN = [-3, 2, -2, 3, -2.5, 2.5, -2];
const line = { display: "flex", whiteSpace: "nowrap" };

/** Letters that fit `width` at `size`, near enough: this face averages just over half its size. */
const room = (width, size) => Math.max(4, Math.floor(width / (size * 0.56)));

export async function drawPost(post, shape = "portrait", page = 1) {
  const [W, H] = SHAPES[shape];
  const pages = pagesOf(post);
  const at = Math.min(Math.max(1, page), pages.length) - 1;
  const items = pages[at];
  const C = post.dark ? { ground: OG.ink, ink: "#FFFFFF", soft: "#B4BAC4", line: "#3A3F48", block: "#FFFFFF", onBlock: OG.ink } : { ...OG, block: OG.ink, onBlock: "#FFFFFF" };
  const wide = shape === "landscape", story = shape === "story";
  const side = wide ? 40 : 46;
  // Instagram covers the top and bottom of a story with its own buttons.
  const top = story ? 200 : wide ? 26 : 42, bottom = story ? 250 : wide ? 22 : 36;
  const inner = W - side * 2;

  const long = post.title.length;
  const titleSize = wide ? (long > 34 ? 38 : 46) : long > 40 ? 50 : long > 26 ? 60 : 74;
  const titleLines = Math.ceil(long / room(inner, titleSize));
  const headH = (wide ? 0 : 52) + 20 + titleSize * 1.04 * (wide ? 1 : Math.min(2, titleLines)) + (post.subtitle ? (wide ? 26 : 38) : 0) + 16;
  const footH = wide ? 74 : 118;
  const gridH = H - top - bottom - headH - footH - (wide ? 20 : 52);

  const sealed = items.length > 0 && items.every((x) => x.kind === "sealed");
  // Words under a card grow with it, so the height they need depends on the
  // answer. Twice round is enough to settle.
  const type = (w) => { const k = Math.min(1.9, Math.max(0.74, w / 164)); return { price: Math.round(33 * k), name: Math.round(17.5 * k), under: Math.round(15.5 * k) }; };
  let box = { w: 164 }, t = type(164);
  for (let i = 0; i < 3; i++) {
    t = type(box.w);
    box = layout(Math.max(1, items.length), inner, gridH, { ratio: sealed ? 1 : 63 / 88, words: Math.round(t.price * 0.72 + t.name * 1.25 + t.under * 1.3 + 8), gap: wide ? 12 : 20, max: story ? 820 : 640 });
  }
  t = type(box.w);
  const cell = Math.floor(inner / box.cols);

  const art = await Promise.all(items.map((x) => loadArt(x.image, box.w)));
  const link = linkFor(post);
  const qr = post.qr ? qrPath(`https://${link}`) : null;
  const qrSize = wide ? 74 : 108;
  const linkSize = wide ? 24 : Math.min(38, Math.floor((inner - (qr ? qrSize + 30 : 0)) / (link.length * 0.56)));

  const picture = (x, i) => {
    const turn = post.tilt ? `rotate(${LEAN[i % LEAN.length] * (sealed ? 0.6 : 1)}deg)` : "rotate(0deg)";
    // A sealed product is a photo on white, so it gets no card corners.
    const round = x.kind === "sealed" ? 6 : Math.round(box.w * 0.046);
    const shadow = `0 ${Math.round(box.w * 0.075)}px ${Math.round(box.w * 0.12)}px ${-Math.round(box.w * 0.045)}px rgba(10,15,25,${post.dark ? 0.9 : 0.5})`;
    const base = { width: box.w, height: box.h, borderRadius: round, transform: turn };
    if (art[i]) return x.kind === "sealed"
      // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
      ? <div style={{ ...base, display: "flex", alignItems: "center", justifyContent: "center", background: "#FFFFFF" }}><img src={art[i]} width={box.w - 8} height={box.h - 8} style={{ objectFit: "contain" }} /></div>
      // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
      : <img src={art[i]} width={box.w} height={box.h} style={{ ...base, objectFit: "cover", boxShadow: shadow }} />;
    return <div style={{ ...base, display: "flex", alignItems: "center", justifyContent: "center", background: post.dark ? "#2A2E36" : OG.ink }}><Mark width={Math.round(box.w * 0.6)} /></div>;
  };

  const img = new ImageResponse((
    <div style={{ width: W, height: H, display: "flex", flexDirection: "column", background: C.ground, color: C.ink, fontFamily: OG_FACE, fontWeight: 600, padding: `${top}px ${side}px ${bottom}px` }}>
      {!wide && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 52 }}>
          <Lockup size={37} dark={post.dark} />
          <div style={{ ...line, fontSize: 22 }}>{longDate(post.asOf)}{pages.length > 1 ? `  ·  ${at + 1} of ${pages.length}` : ""}</div>
        </div>
      )}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: wide ? 0 : 20 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", fontSize: titleSize, fontWeight: 900, letterSpacing: -titleSize * 0.04, lineHeight: 1.02 }}>{wide ? fit(post.title, room(inner - 250, titleSize)) : post.title}</div>
          {post.subtitle && <div style={{ ...line, fontSize: wide ? 20 : 25, color: C.soft, marginTop: wide ? 4 : 8 }}>{fit(post.subtitle, room(wide ? inner - 250 : inner, wide ? 20 : 25))}</div>}
        </div>
        {wide && <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}><Lockup size={29} dark={post.dark} /><div style={{ ...line, fontSize: 17, marginTop: 8 }}>{longDate(post.asOf)}{pages.length > 1 ? `  ·  ${at + 1} of ${pages.length}` : ""}</div></div>}
      </div>
      <div style={{ display: "flex", height: wide ? 4 : 6, background: C.ink, marginTop: wide ? 12 : 16 }} />

      <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: items.length > box.cols ? "space-around" : "center", paddingTop: wide ? 10 : 22, paddingBottom: wide ? 2 : 8 }}>
        {Array.from({ length: box.rows }, (_, r) => (
          <div key={r} style={{ display: "flex", justifyContent: "center" }}>
            {items.slice(r * box.cols, (r + 1) * box.cols).map((x, c) => {
              const i = r * box.cols + c, under = underLine(x, post);
              return (
                <div key={x.id} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: cell }}>
                  {picture(x, i)}
                  <div style={{ ...line, marginTop: -Math.round(t.price * 0.55), padding: `0 ${Math.round(t.price * 0.3)}px ${Math.round(t.price * 0.12)}px`, background: C.block, color: C.onBlock, fontSize: t.price, fontWeight: 900, letterSpacing: -t.price * 0.03, lineHeight: 1.12 }}>{money(x.pence)}</div>
                  <div style={{ ...line, fontSize: t.name, marginTop: 5 }}>{fit(`${post.rank && post.items.length > 1 ? `${at * post.per + i + 1}. ` : ""}${pictureName(x, post)}`, room(cell - 14, t.name))}</div>
                  {under && <div style={{ ...line, fontSize: t.under, color: C.soft }}>{fit(under, room(cell - 18, t.under))}</div>}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: footH, borderTop: `2px solid ${C.line}`, paddingTop: wide ? 6 : 12 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          <div style={{ ...line, fontSize: wide ? 16 : 20, color: C.soft }}>{`${basisLine(post)}.${wide ? "" : !post.code ? "" : post.basis === "guide" ? " Today’s:" : " Full list:"}`}</div>
          <div style={{ ...line, marginTop: wide ? 5 : 9, padding: `${Math.round(linkSize * 0.06)}px ${Math.round(linkSize * 0.34)}px ${Math.round(linkSize * 0.17)}px`, background: C.block, color: C.onBlock, fontSize: linkSize, fontWeight: 900, letterSpacing: -linkSize * 0.02 }}>{link}</div>
        </div>
        {qr && <svg width={qrSize} height={qrSize} viewBox={`0 0 ${qr.size} ${qr.size}`}><rect width={qr.size} height={qr.size} fill="#FFFFFF" /><path d={qr.d} fill={OG.ink} /></svg>}
      </div>
    </div>
  ), { width: W, height: H, ...(await ogFonts()) });
  return Buffer.from(await img.arrayBuffer());
}
