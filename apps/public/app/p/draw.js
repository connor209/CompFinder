import { ImageResponse } from "next/og";
import { OG, OG_FACE, ogFonts } from "@/lib/og";
import { fit } from "@/lib/share-card";
import { longDate, money } from "@/lib/market/format";
import { LEAN, SHAPES, basisLine, exact, factsOf, formatOf, itemPrice, layout, linkFor, numbered, pagesOf, pictureName, priceText, sideTrim, swingLine, swingPct, totalOf, underLine } from "@/lib/studio/post";
import { lotNote, lotParts, lotText } from "@/lib/studio/worth";
import { loadArt } from "@/lib/studio/art";
import { qrPath } from "@/lib/qr";
import { Lockup, Mark } from "../Brand";

/**
 * The one renderer for a Studio post: the preview, the saved picture and what
 * a link to the post unfurls as. Buffered, because Satori throws while the
 * response is streaming, past any catch.
 */
const line = { display: "flex", whiteSpace: "nowrap" };

/** Letters that fit `width` at `size`, near enough: this face averages just over half its size. */
const room = (width, size) => Math.max(4, Math.floor(width / (size * 0.56)));

export async function drawPost(post, shape = "portrait", page = 1) {
  const [W, H] = SHAPES[shape];
  const pages = pagesOf(post);
  const at = Math.min(Math.max(1, page), pages.length) - 1;
  const { items, from, hide, kind } = pages[at];
  const format = formatOf(post);
  const C = post.dark ? { ground: OG.ink, ink: "#FFFFFF", soft: "#B4BAC4", line: "#3A3F48", block: "#FFFFFF", onBlock: OG.ink } : { ...OG, block: OG.ink, onBlock: "#FFFFFF" };
  // A swipe set changes its heading as it goes: the post's, each card's, then ours.
  const only = items[0], title = kind === "one" ? pictureName(only, post) : kind === "end" ? "What are yours worth?" : post.title;
  const subtitle = kind === "one" ? [only.set, only.kind === "card" && only.number].filter(Boolean).join(", ") : kind === "end" ? "Type any card, see what it sells for in the UK. Free." : [post.subtitle, format === "guess" && (hide ? "Answers in the next picture" : "The answers")].filter(Boolean).join(". ");
  const wide = shape === "landscape", story = shape === "story";
  const side = (wide ? 40 : 46) + sideTrim(SHAPES[shape]);
  // Instagram covers the top and bottom of a story with its own buttons.
  const top = story ? 200 : wide ? 26 : 42, bottom = story ? 250 : wide ? 22 : 36;
  const inner = W - side * 2;

  const long = title.length;
  const titleSize = kind === "cover" && !wide ? (long > 40 ? 76 : long > 22 || shape === "square" ? 92 : 128) : wide ? (long > 34 ? 38 : 46) : long > 40 ? 50 : long > 26 ? 60 : 74;
  const titleLines = Math.ceil(long / room(inner, titleSize));
  const headH = (wide ? 0 : 52) + 20 + titleSize * 1.04 * (wide ? 1 : Math.min(kind === "cover" ? 3 : 2, titleLines)) + (subtitle ? (wide ? 26 : 38) : 0) + 16;
  const footH = wide ? 74 : 118;
  const sumH = format === "worth" ? (wide ? 62 : 132) : format !== "budget" ? 0 : wide ? 48 : 92;
  const gridH = H - top - bottom - headH - footH - (wide ? 20 : 52) - sumH;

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
  const ratio = sealed ? 1 : 63 / 88, orW = wide ? 110 : 128;
  if (format === "versus") {
    // Two names have the width to themselves, so they can be bigger than a list's.
    t = wide ? { price: 46, name: 25, under: 20 } : { price: 74, name: 38, under: 28 };
    const w = Math.floor(Math.min((inner - orW) / 2 - 14, (gridH - t.price * 0.72 - t.name * 1.25 - t.under * 1.3 - 14) * ratio));
    box = { cols: 2, rows: 1, w, h: Math.floor(w / ratio) };
  } else if (format === "spotlight") {
    const w = Math.floor(Math.min(story ? inner * 0.72 : inner * 0.56, (gridH * (story ? 0.7 : 1) - (wide ? 14 : 30)) * ratio));
    box = { cols: 1, rows: 1, w, h: Math.floor(w / ratio) };
  }
  if (kind) {
    const n = items.length, h = gridH - (wide ? 20 : 40) - (kind === "end" ? 0 : wide ? (kind === "one" ? 0 : 74) : kind === "one" ? 190 : 120);
    // Fanned cards lie over each other, so three of them take about twice one's width.
    const w = Math.floor(Math.min(h * ratio, kind === "one" ? (wide ? inner * 0.4 : inner) : inner / (1 + (n - 1) * 0.55) - 24));
    box = { cols: 1, rows: 1, w, h: Math.floor(w / ratio) };
  }
  const cell = Math.floor(inner / box.cols);

  const art = await Promise.all(items.map((x) => loadArt(x.image, box.w)));
  const link = linkFor(post);
  const qr = post.qr ? qrPath(`https://${link}`) : null;
  const qrSize = wide ? 74 : 108;
  const linkSize = wide ? 24 : Math.min(38, Math.floor((inner - (qr ? qrSize + 30 : 0)) / (link.length * 0.56)));

  const picture = (x, i, lean = LEAN[i % LEAN.length]) => {
    const turn = post.tilt ? `rotate(${lean * (sealed ? 0.6 : 1)}deg)` : "rotate(0deg)";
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

  /** The price, in its black block. Hidden, the block stays and the figure goes. */
  const priceBlock = (x, size, style) => <div style={{ ...line, padding: `0 ${Math.round(size * 0.3)}px ${Math.round(size * 0.12)}px`, background: C.block, color: C.onBlock, fontSize: size, fontWeight: 900, letterSpacing: -size * 0.03, lineHeight: 1.12, ...style }}>{hide ? "£?" : itemPrice(x, post)}</div>;

  // A range is twice as long as a price, so it may have to come down a size to stay in its column.
  const priceSize = (x) => (format === "worth" ? Math.min(t.price, Math.floor((cell - 8) / (itemPrice(x, post).length * 0.6 + 0.6))) : t.price);
  const grid = () => Array.from({ length: box.rows }, (_, r) => (
    <div key={r} style={{ display: "flex", justifyContent: "center" }}>
      {items.slice(r * box.cols, (r + 1) * box.cols).map((x, c) => {
        const i = r * box.cols + c, under = underLine(x, post);
        return (
          <div key={x.id} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: cell }}>
            {picture(x, i)}
            {priceBlock(x, priceSize(x), { marginTop: -Math.round(t.price * 0.55) })}
            <div style={{ ...line, fontSize: t.name, marginTop: 5 }}>{fit(`${numbered(post) ? `${from + i + 1}. ` : ""}${pictureName(x, post)}`, room(cell - 14, t.name))}</div>
            {under && <div style={{ ...line, fontSize: t.under, color: C.soft }}>{fit(under, room(cell - 18, t.under))}</div>}
          </div>
        );
      })}
    </div>
  ));

  /** Side by side with "or" between. */
  const versus = () => {
    const w = (inner - orW) / 2;
    const one = (x, i) => {
      const under = underLine(x, post), words = pictureName(x, post), name = Math.max(t.name * 0.8, Math.min(t.name, (w - 6) / (words.length * 0.56)));
      return (
        <div key={x.id} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: w }}>
          {picture(x, i)}
          {priceBlock(x, t.price, { marginTop: -Math.round(t.price * 0.55) })}
          <div style={{ display: "flex", justifyContent: "center", textAlign: "center", width: w, lineHeight: 1.15, fontSize: name, marginTop: 8 }}>{fit(words, room(w, name) * 2 - 4)}</div>
          {under && <div style={{ ...line, fontSize: t.under, color: C.soft }}>{fit(under, room(w, t.under))}</div>}
        </div>
      );
    };
    return (
      <div style={{ display: "flex", justifyContent: "center" }}>
        {items[0] && one(items[0], 0)}
        {items.length > 1 && <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: orW, height: box.h, fontSize: wide ? 54 : 70, fontWeight: 900, letterSpacing: -2 }}>or</div>}
        {items[1] && one(items[1], 1)}
      </div>
    );
  };

  /** One card and what there is to say about it. */
  const spotlight = () => {
    const x = items[0];
    if (!x) return null;
    const facts = factsOf(x, post), gap = wide ? 46 : 50;
    const w = story ? inner : inner - box.w - gap;
    const size = wide ? 72 : story ? 118 : 96;
    const price = Math.min(size, Math.floor(w / (priceText(x.pence, post).length * 0.62 + 0.6)));
    const small = wide ? 18 : story ? 26 : 23, big = wide ? 24 : story ? 34 : 31;
    const name = post.title.toLowerCase().includes(x.name.toLowerCase()) ? null : x.name;
    // Two to a line under a story's card, one to a line beside anything else.
    const cols = story ? 2 : 1, fw = Math.floor((w - (cols - 1) * 40) / cols);
    const list = (
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", width: w, marginTop: wide ? 14 : 26 }}>
        {facts.slice(0, wide ? 5 : 6).map(([k, v]) => (
          <div key={k} style={{ display: "flex", flexDirection: wide ? "row" : "column", justifyContent: wide ? "space-between" : "flex-start", alignItems: wide ? "center" : "flex-start", width: fw, borderTop: `2px solid ${C.line}`, padding: wide ? "7px 0 8px" : "9px 0 13px" }}>
            <div style={{ ...line, fontSize: small, color: C.soft }}>{k}</div>
            <div style={{ ...line, fontSize: big, fontWeight: 900, letterSpacing: -big * 0.02 }}>{fit(v, room(wide ? fw - 150 : fw, big))}</div>
          </div>
        ))}
      </div>
    );
    if (story) return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        {picture(x, 0)}
        {priceBlock(x, price, { marginTop: -Math.round(price * 0.55) })}
        {name && <div style={{ ...line, fontSize: 40, marginTop: 8 }}>{fit(name, room(w, 40))}</div>}
        {list}
      </div>
    );
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingLeft: 10 }}>
        {picture(x, 0)}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", width: w }}>
          {name && <div style={{ display: "flex", fontSize: wide ? 30 : 40, fontWeight: 900, letterSpacing: -1, lineHeight: 1.1, marginBottom: 14 }}>{name}</div>}
          {priceBlock(x, price)}
          {list}
        </div>
      </div>
    );
  };

  /** Up to three cards spread like a hand, the first on top. */
  const fan = () => {
    const step = Math.round(box.w * 0.55), n = items.length, spots = n === 3 ? [1, 0, 2] : n === 2 ? [0, 1] : [0];
    return (
      <div style={{ display: "flex", position: "relative", width: box.w + step * (n - 1), height: box.h }}>
        {items.map((x, i) => i).reverse().map((i) => <div key={i} style={{ display: "flex", position: "absolute", top: i || n < 3 ? Math.round(box.h * 0.03) : 0, left: spots[i] * step }}>{picture(items[i], i, n === 1 ? -3 : spots[i] === 0 ? -5 : spots[i] === n - 1 ? 5 : -1)}</div>)}
      </div>
    );
  };
  const arrow = (w, colour) => <svg width={w} height={w * 0.5} viewBox="0 0 40 20"><path d="M1 10H37M28 1.5L37.5 10L28 18.5" fill="none" stroke={colour} strokeWidth="3.4" /></svg>;
  const cover = () => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      {fan()}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: inner, marginTop: wide ? 8 : 34 }}>
        <div style={{ ...line, padding: wide ? "0 12px 5px" : "0 22px 10px", background: C.block, color: C.onBlock, fontSize: wide ? 34 : 62, fontWeight: 900, letterSpacing: wide ? -1 : -2, lineHeight: 1.12 }}>{swingLine(post)}</div>
        <div style={{ display: "flex", alignItems: "center", fontSize: wide ? 24 : 36, fontWeight: 900 }}><span style={{ marginRight: 16 }}>Swipe</span>{arrow(wide ? 40 : 64, C.ink)}</div>
      </div>
    </div>
  );
  const one = () => {
    const x = items[0], p = swingPct(x), pct = p == null ? "" : `${Math.abs(Math.round(p * 100))}%`, down = p < 0;
    const size = wide ? 62 : 100, small = wide ? 20 : 28, tint = post.dark ? (down ? "#FF8A80" : "#5FD69A") : down ? OG.down : OG.up;
    const old = <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
      <div style={{ ...line, fontSize: small, color: C.soft }}>{x.then ? `${post.from === "low" ? "Low" : "High"}, ${longDate(x.then.at)}` : ""}</div>
      <div style={{ ...line, fontSize: size, fontWeight: 900, letterSpacing: -size * 0.03, lineHeight: 1.12, color: C.soft }}>{x.then ? money(x.then.pence) : ""}</div>
    </div>;
    const moved = <div style={{ display: "flex", flexDirection: "column", alignItems: "center", margin: wide ? "14px 0" : 0 }}>
      <div style={{ display: "flex", alignItems: "center", fontSize: wide ? 34 : 46, fontWeight: 900, letterSpacing: -1, color: tint }}>
        {pct && <svg width={wide ? 20 : 28} height={wide ? 17 : 24} viewBox="0 0 20 17" style={{ marginRight: 10 }}><path d={down ? "M0 0H20L10 17Z" : "M0 17H20L10 0Z"} fill={tint} /></svg>}{pct}
      </div>
      {!wide && arrow(74, C.ink)}
    </div>;
    const now = <div style={{ display: "flex", flexDirection: "column", alignItems: wide ? "flex-start" : "flex-end" }}>
      <div style={{ ...line, fontSize: small, color: C.soft }}>{`Now, ${longDate(x.at || post.asOf)}`}</div>
      {priceBlock(x, size, { marginTop: 4 })}
    </div>;
    return wide
      ? <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>{picture(x, 0, LEAN[from % LEAN.length])}<div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", marginLeft: 90 }}>{old}{moved}{now}</div></div>
      : <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>{picture(x, 0, LEAN[from % LEAN.length])}<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: inner, marginTop: 40 }}>{old}{moved}{now}</div></div>;
  };
  const end = () => <div style={{ display: "flex", justifyContent: "center" }}>{fan()}</div>;

  const total = totalOf(post), left = (post.budget || 0) - total, sum = wide ? 34 : 58;
  const body = { cover, one, end }[kind] || { versus, spotlight }[format] || grid;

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
          <div style={{ display: "flex", fontSize: titleSize, fontWeight: 900, letterSpacing: -titleSize * 0.04, lineHeight: 1.02 }}>{wide ? fit(title, room(inner - 250, titleSize)) : title}</div>
          {subtitle && <div style={{ ...line, fontSize: wide ? 20 : 25, color: C.soft, marginTop: wide ? 4 : 8 }}>{fit(subtitle, room(wide ? inner - 250 : inner, wide ? 20 : 25))}</div>}
        </div>
        {wide && <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}><Lockup size={29} dark={post.dark} /><div style={{ ...line, fontSize: 17, marginTop: 8 }}>{longDate(post.asOf)}{pages.length > 1 ? `  ·  ${at + 1} of ${pages.length}` : ""}</div></div>}
      </div>
      <div style={{ display: "flex", height: wide ? 4 : 6, background: C.ink, marginTop: wide ? 12 : 16 }} />

      <div style={{ display: "flex", flex: 1, flexDirection: "column", justifyContent: items.length > box.cols ? "space-around" : "center", paddingTop: wide ? 10 : 22, paddingBottom: wide ? 2 : 8 }}>
        {body()}
      </div>

      {format === "worth" && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: sumH, paddingBottom: wide ? 6 : 16 }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ ...line, fontSize: wide ? 24 : 36, fontWeight: 900, letterSpacing: -0.6 }}>Estimated market value</div>
            {(wide ? [lotNote(post, items.length)] : lotParts(post, items.length)).filter(Boolean).map((t) => <div key={t} style={{ ...line, fontSize: wide ? 17 : 22, color: C.soft, marginTop: 2 }}>{fit(t, room(inner - lotText(post).length * sum * 0.6 - 30, wide ? 17 : 22))}</div>)}
          </div>
          <div style={{ ...line, padding: `0 ${Math.round(sum * 0.3)}px ${Math.round(sum * 0.12)}px`, background: C.block, color: C.onBlock, fontSize: sum, fontWeight: 900, letterSpacing: -sum * 0.03, lineHeight: 1.12 }}>{lotText(post)}</div>
        </div>
      )}
      {format === "budget" && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: sumH, paddingBottom: wide ? 6 : 16 }}>
          <div style={{ ...line, fontSize: wide ? 24 : 34, fontWeight: 900, letterSpacing: -0.6 }}>{`${post.items.length === 1 ? "It comes" : `All ${post.items.length} come`} to`}{left > 0 && <span style={{ marginLeft: 14, fontWeight: 600, color: C.soft }}>{`with ${exact(left)} to spare`}</span>}</div>
          <div style={{ ...line, padding: `0 ${Math.round(sum * 0.3)}px ${Math.round(sum * 0.12)}px`, background: C.block, color: C.onBlock, fontSize: sum, fontWeight: 900, letterSpacing: -sum * 0.03, lineHeight: 1.12 }}>{exact(total)}</div>
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: footH, borderTop: `2px solid ${C.line}`, paddingTop: wide ? 6 : 12 }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
          <div style={{ ...line, fontSize: wide ? 16 : 20, color: C.soft }}>{`${basisLine(post)}.${wide ? "" : !post.code ? "" : post.basis === "guide" ? format === "guess" ? " Answers:" : " Today’s:" : format === "guess" ? " Answers:" : ["grid", "worth"].includes(format) ? " Full list:" : " More at:"}`}</div>
          <div style={{ ...line, marginTop: wide ? 5 : 9, padding: `${Math.round(linkSize * 0.06)}px ${Math.round(linkSize * 0.34)}px ${Math.round(linkSize * 0.17)}px`, background: C.block, color: C.onBlock, fontSize: linkSize, fontWeight: 900, letterSpacing: -linkSize * 0.02 }}>{link}</div>
        </div>
        {qr && <svg width={qrSize} height={qrSize} viewBox={`0 0 ${qr.size} ${qr.size}`}><rect width={qr.size} height={qr.size} fill="#FFFFFF" /><path d={qr.d} fill={OG.ink} /></svg>}
      </div>
    </div>
  ), { width: W, height: H, ...(await ogFonts()) });
  return Buffer.from(await img.arrayBuffer());
}
