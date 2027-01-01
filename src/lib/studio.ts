"use client";
// Video agent: turns listing photos into a 9:16 video with text, motion and music, in the browser.
// The quality agent (check) inspects the result before it can be attached to a listing.
export type Style = "bold" | "calm" | "flash";
const W = 720, H = 1280, FPS = 30;
const LOOK: Record<Style, { bg: string; ink: string; accent: string; notes: number[]; beat: number; wave: OscillatorType }> = {
  bold: { bg: "#ff6b2c", ink: "#14100d", accent: "#ffffff", notes: [110, 110, 164.8, 146.8], beat: 0.36, wave: "sawtooth" },
  calm: { bg: "#17352c", ink: "#f4efe4", accent: "#9fe3c2", notes: [220, 277.2, 329.6, 277.2], beat: 0.6, wave: "sine" },
  flash: { bg: "#ffd400", ink: "#14100d", accent: "#d3122a", notes: [130.8, 196, 174.6, 196], beat: 0.27, wave: "square" },
};

export const pickStyle = (category: string, urgent: boolean): Style => (urgent ? "flash" : ["medical", "services", "education", "environment"].includes(category) ? "calm" : "bold");
export const supported = () => typeof MediaRecorder !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number) {
  for (let size = 76; size >= 40; size -= 6) {
    ctx.font = `800 ${size}px "Rubik Variable", sans-serif`;
    const lines: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > width && line) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
    if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= width)) return { lines, size };
  }
  return null; // would be too small to read
}

function music(ac: AudioContext, out: AudioNode, look: (typeof LOOK)[Style], seconds: number) {
  for (let i = 0; i * look.beat < seconds; i++) {
    const at = ac.currentTime + i * look.beat, osc = ac.createOscillator(), g = ac.createGain();
    osc.type = look.wave;
    osc.frequency.value = look.notes[Math.floor(i / 4) % 4] * (i % 4 === 2 ? 2 : i % 4 === 3 ? 1.5 : 1);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(look.wave === "sine" ? 0.16 : 0.05, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + look.beat * 0.95);
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + look.beat);
  }
}

export async function makeVideo(photos: string[], text: { title: string; price: string; facts: string }, style: Style, rtl: boolean, onProgress: (p: number) => void): Promise<Blob | null> {
  const look = LOOK[style];
  await document.fonts.load('800 60px "Rubik Variable"', text.title);
  const imgs = await Promise.all(photos.slice(0, 5).map(async (src) => createImageBitmap(await (await fetch(src)).blob())));
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = canvas.getContext("2d")!;
  ctx.direction = rtl ? "rtl" : "ltr";
  const title = wrap(ctx, text.title, W - 110, 3);
  if (!title) return null;
  const slide = 2.6, seconds = Math.max(6, imgs.length * slide + 1.4);
  const ac = new AudioContext(), dest = ac.createMediaStreamDestination();
  const stream = canvas.captureStream(FPS);
  dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  const mimeType = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
  const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<Blob>((r) => (rec.onstop = () => r(new Blob(chunks, { type: rec.mimeType }))));
  // Text sits above the photo, because the feed card covers the lower part of the video
  const split = H * 0.46, room = H - split, x = rtl ? W - 55 : 55;
  const draw = (t: number) => {
    const n = Math.floor(t / slide), p = (t % slide) / slide, img = imgs[n % imgs.length];
    ctx.fillStyle = look.bg;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, split, W, room); ctx.clip();
    const k = Math.max(W / img.width, room / img.height) * (1.03 + p * 0.09), enter = Math.min(1, p * 7), off = n && t > 0.1 ? (1 - enter) * W * (rtl ? -1 : 1) : 0;
    if (off) { const prev = imgs[(n - 1) % imgs.length], pk = Math.max(W / prev.width, room / prev.height) * 1.12; ctx.drawImage(prev, (W - prev.width * pk) / 2, split + (room - prev.height * pk) / 2, prev.width * pk, prev.height * pk); }
    ctx.drawImage(img, (W - img.width * k) / 2 + off, split + (room - img.height * k) / 2, img.width * k, img.height * k);
    ctx.restore();
    const rise = (delay: number) => { const e = Math.min(1, Math.max(0, (t - delay) * 3)); return (1 - e) ** 3 * 60; };
    ctx.textAlign = rtl ? "right" : "left";
    ctx.fillStyle = look.ink;
    ctx.font = `800 ${title.size}px "Rubik Variable", sans-serif`;
    let y = 165 + title.size;
    for (const l of title.lines) { ctx.fillText(l, x, y + rise(0.1)); y += title.size * 1.12; }
    ctx.font = '500 34px "Rubik Variable", sans-serif';
    ctx.fillText(text.facts, x, y + 4 + rise(0.35), W - 110);
    if (text.price) {
      ctx.font = '800 64px "Rubik Variable", sans-serif';
      const w = Math.min(ctx.measureText(text.price).width, W - 170) + 56, pop = Math.min(1, Math.max(0.01, (t - 0.6) * 4));
      ctx.save();
      ctx.translate(rtl ? W - 55 - w / 2 : 55 + w / 2, split); ctx.scale(pop, pop);
      ctx.fillStyle = look.accent; ctx.fillRect(-w / 2, -48, w, 96);
      ctx.fillStyle = style === "flash" ? "#fff" : "#14100d"; ctx.textAlign = "center"; ctx.fillText(text.price, 0, 23, w - 40);
      ctx.restore();
    }
  };
  draw(0);
  await ac.resume();
  music(ac, dest, look, seconds);
  rec.start(500);
  const start = performance.now();
  await new Promise<void>((r) => {
    const timer = setInterval(() => {
      const t = (performance.now() - start) / 1000;
      if (t >= seconds) { clearInterval(timer); r(); return; }
      draw(t);
      onProgress(t / seconds);
    }, 1000 / FPS);
  });
  rec.stop();
  const blob = await done;
  await ac.close();
  return (await check(blob, seconds)) ? blob : null;
}

async function check(blob: Blob, seconds: number): Promise<boolean> {
  if (blob.size < 50_000 || blob.size > 50 * 1024 * 1024) return false;
  const v = document.createElement("video"), url = URL.createObjectURL(blob);
  v.muted = true; v.preload = "auto"; v.src = url;
  const wait = (ev: string) => new Promise<boolean>((r) => { const t = setTimeout(() => r(false), 8000); v.addEventListener(ev, () => { clearTimeout(t); r(true); }, { once: true }); });
  try {
    if (!(await wait("loadeddata")) || v.videoWidth !== W || v.videoHeight !== H) return false;
    if (!Number.isFinite(v.duration)) { const d = wait("seeked"); v.currentTime = 1e6; await d; } // recorded WebM has no duration until the end is read
    const length = Number.isFinite(v.duration) ? v.duration : v.currentTime;
    if (Math.abs(length - seconds) > 2) return false;
    const s = wait("seeked"); v.currentTime = length / 2; await s;
    const c = Object.assign(document.createElement("canvas"), { width: 36, height: 64 }), ctx = c.getContext("2d")!;
    ctx.drawImage(v, 0, 0, 36, 64);
    const px = ctx.getImageData(0, 0, 36, 64).data;
    let lo = 255, hi = 0;
    for (let i = 0; i < px.length; i += 4) { lo = Math.min(lo, px[i + 1]); hi = Math.max(hi, px[i + 1]); }
    return hi - lo > 25; // a blank frame has no contrast
  } finally { URL.revokeObjectURL(url); }
}
