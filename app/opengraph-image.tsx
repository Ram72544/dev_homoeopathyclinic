import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { ImageResponse } from "next/og";
import { site } from "@/lib/site-config";

export const alt = `${site.name} — ${site.about.doctorName}, ${site.about.credentials}`;

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

type LoadedFont = {
  name: string;
  data: ArrayBuffer;
  weight: 400 | 500 | 600 | 700;
  style: "normal" | "italic";
};

async function getLogoDataUri(): Promise<string> {
  const logoPath = path.join(process.cwd(), "public", "logo-concept-1-transparent.png");
  const originalBuffer = fs.readFileSync(logoPath);

  try {
    const { data, info } = await sharp(originalBuffer)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const { width: w, height: h, channels: c } = info;
    const idx = (x: number, y: number) => (y * w + x) * c;
    const visited = new Uint8Array(w * h);
    const queue: number[] = [];

    const isBeige = (i: number) => {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a < 20) return false;
      return (
        r >= 216 &&
        g >= 205 &&
        b >= 184 &&
        r - b >= 6 &&
        r - b <= 44 &&
        r - g >= 0 &&
        r - g <= 22
      );
    };

    const seeds: Array<[number, number]> = [
      [190, 120],
      [370, 160],
      [290, 70],
      [390, 140],
      [170, 220],
      [400, 200],
      [125, 225],
      [280, 535],
      [255, 545],
      [335, 545],
    ];

    for (const [sx, sy] of seeds) {
      if (sx >= 0 && sx < w && sy >= 0 && sy < h && isBeige(idx(sx, sy))) {
        const p = sy * w + sx;
        visited[p] = 1;
        queue.push(sx, sy);
      }
    }

    for (let x = 190; x <= 390; x += 10) {
      for (let y = 515; y <= 575; y += 8) {
        const p = y * w + x;
        if (!visited[p] && isBeige(idx(x, y))) {
          visited[p] = 1;
          queue.push(x, y);
        }
      }
    }

    let head = 0;
    while (head < queue.length) {
      const x = queue[head++];
      const y = queue[head++];
      data[idx(x, y) + 3] = 0;
      const neighbors: Array<[number, number]> = [
        [x + 1, y],
        [x - 1, y],
        [x, y + 1],
        [x, y - 1],
      ];
      for (const [nx, ny] of neighbors) {
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        const np = ny * w + nx;
        if (visited[np]) continue;
        if (isBeige(idx(nx, ny))) {
          visited[np] = 1;
          queue.push(nx, ny);
        }
      }
    }

    const cleanedPng = await sharp(data, {
      raw: { width: w, height: h, channels: c },
    })
      .png()
      .toBuffer();

    return `data:image/png;base64,${cleanedPng.toString("base64")}`;
  } catch {
    return `data:image/png;base64,${originalBuffer.toString("base64")}`;
  }
}

async function fetchFont(url: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(url, { cache: "force-cache" });
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

function readLocalFont(filePath: string): ArrayBuffer | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const buf = fs.readFileSync(filePath);
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  } catch {
    return null;
  }
}

async function loadFonts(): Promise<LoadedFont[]> {
  const [playfairRegular, playfairItalic, dmSansMedium, dmSansSemiBold] = await Promise.all([
    fetchFont(
      "https://fonts.gstatic.com/s/playfairdisplay/v40/nuFvD-vYSZviVYUb_rj3ij__anPXJzDwcbmjWBN2PKd3vUDQ.ttf"
    ),
    fetchFont(
      "https://fonts.gstatic.com/s/playfairdisplay/v40/nuFRD-vYSZviVYUb_rj3ij__anPXDTnCjmHKM4nYO7KN_pqTbtY.ttf"
    ),
    fetchFont(
      "https://fonts.gstatic.com/s/dmsans/v17/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAkJxhTg.ttf"
    ),
    fetchFont(
      "https://fonts.gstatic.com/s/dmsans/v17/rP2tp2ywxg089UriI5-g4vlH9VoD8CmcqZG40F9JadbnoEwAfJthTg.ttf"
    ),
  ]);

  const fonts: LoadedFont[] = [];

  const serifReg =
    playfairRegular ??
    readLocalFont("/System/Library/Fonts/Supplemental/Georgia.ttf") ??
    readLocalFont(
      path.join(process.cwd(), "node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf")
    );
  const serifItal =
    playfairItalic ??
    readLocalFont("/System/Library/Fonts/Supplemental/Georgia Italic.ttf") ??
    readLocalFont(
      path.join(process.cwd(), "node_modules/pdfjs-dist/standard_fonts/LiberationSans-Italic.ttf")
    );
  const sansMed =
    dmSansMedium ??
    readLocalFont(
      path.join(process.cwd(), "node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf")
    );
  const sansSemi =
    dmSansSemiBold ??
    readLocalFont(
      path.join(process.cwd(), "node_modules/pdfjs-dist/standard_fonts/LiberationSans-Bold.ttf")
    );

  if (serifReg) {
    fonts.push({ name: "Playfair Display", data: serifReg, weight: 500, style: "normal" });
  }
  if (serifItal) {
    fonts.push({ name: "Playfair Display", data: serifItal, weight: 500, style: "italic" });
  }
  if (sansMed) {
    fonts.push({ name: "DM Sans", data: sansMed, weight: 500, style: "normal" });
  }
  if (sansSemi) {
    fonts.push({ name: "DM Sans", data: sansSemi, weight: 600, style: "normal" });
  }

  return fonts;
}

export default async function OpenGraphImage() {
  const [logoSrc, fonts] = await Promise.all([getLogoDataUri(), loadFonts()]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 42,
          backgroundColor: "#E4DDD0",
          backgroundImage:
            "radial-gradient(circle at 86% 18%, rgba(15, 118, 110, 0.16) 0%, rgba(228, 221, 208, 0) 48%), radial-gradient(circle at 14% 88%, rgba(197, 160, 89, 0.22) 0%, rgba(228, 221, 208, 0) 50%)",
          fontFamily: "DM Sans",
        }}
      >
        {/* Centered Floating Frosted Ivory Card */}
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "48px 54px",
            borderRadius: 36,
            backgroundColor: "#EDE7DB",
            border: "1px solid rgba(197, 160, 89, 0.50)",
            boxShadow:
              "-12px -12px 26px rgba(255, 255, 255, 0.68), 18px 22px 46px rgba(20, 35, 29, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.80)",
            gap: 42,
          }}
        >
          {/* Left Column (~62%): High-Impact Editorial Typography */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              height: "100%",
              flex: 1,
            }}
          >
            {/* Top Brand Eyebrow */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  padding: "9px 20px",
                  borderRadius: 999,
                  backgroundColor: "#EFEAE0",
                  border: "1px solid rgba(197, 160, 89, 0.46)",
                  boxShadow:
                    "-6px -6px 14px rgba(255, 255, 255, 0.78), 6px 6px 16px rgba(20, 35, 29, 0.14)",
                  fontSize: 14,
                  fontWeight: 600,
                  letterSpacing: "0.14em",
                  textTransform: "uppercase",
                  color: "#0F766E",
                }}
              >
                {`${site.name} · New Delhi`}
              </div>
            </div>

            {/* Hero Editorial Headline + Subline */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 18,
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  fontFamily: "Playfair Display",
                  fontSize: 66,
                  fontWeight: 500,
                  lineHeight: 1.06,
                  letterSpacing: "-0.02em",
                }}
              >
                <span style={{ color: "#16241D" }}>Gentle, Natural &amp;</span>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-start",
                    marginTop: 2,
                  }}
                >
                  <span
                    style={{
                      color: "#0F766E",
                      fontStyle: "italic",
                    }}
                  >
                    Permanent Healing.
                  </span>
                  <div
                    style={{
                      display: "flex",
                      width: 390,
                      height: 4,
                      marginTop: 8,
                      borderRadius: 999,
                      background:
                        "linear-gradient(90deg, #E8CA7A 0%, #D4AF37 52%, rgba(212, 175, 55, 0) 100%)",
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  fontSize: 23,
                  fontWeight: 500,
                  lineHeight: 1.38,
                  color: "#43534B",
                  maxWidth: 560,
                }}
              >
                Root-cause constitutional care for children &amp; families.
              </div>
            </div>

            {/* Bottom Trust Strip (Readable at 300px phone bubble scale) */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                fontSize: 17,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  padding: "11px 22px",
                  borderRadius: 999,
                  background: "linear-gradient(145deg, #1B3028 0%, #0F1E18 100%)",
                  color: "#FAF8F5",
                  fontWeight: 600,
                  letterSpacing: "0.01em",
                  border: "1px solid rgba(229, 197, 131, 0.48)",
                  boxShadow:
                    "-6px -6px 14px rgba(255, 255, 255, 0.68), 8px 10px 22px rgba(13, 30, 24, 0.34)",
                }}
              >
                {`${site.about.doctorName} · BHMS, MD`}
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  color: "#36463E",
                  fontWeight: 600,
                }}
              >
                <span>8+ Years</span>
                <span style={{ color: "#C5A059" }}>•</span>
                <span>In-Clinic &amp; Online</span>
              </div>
            </div>
          </div>

          {/* Right Column (~38%): Frameless Neumorphic Botanical Emblem */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              width: 332,
              flexShrink: 0,
              gap: 20,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 316,
                height: 316,
                borderRadius: 999,
                background: "linear-gradient(145deg, #F5F1E8 0%, #E5DEC9 100%)",
                border: "1px solid rgba(197, 160, 89, 0.56)",
                boxShadow:
                  "-14px -14px 28px rgba(255, 255, 255, 0.76), 16px 18px 34px rgba(20, 35, 29, 0.16), inset 2px 2px 6px rgba(255, 255, 255, 0.72)",
                padding: 20,
              }}
            >
              <img
                src={logoSrc}
                alt=""
                width={262}
                height={274}
                style={{
                  width: 262,
                  height: 274,
                  objectFit: "contain",
                }}
              />
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "9px 24px",
                borderRadius: 999,
                backgroundColor: "#EFEAE0",
                border: "1px solid rgba(197, 160, 89, 0.44)",
                boxShadow:
                  "-5px -5px 12px rgba(255, 255, 255, 0.78), 5px 5px 14px rgba(20, 35, 29, 0.14)",
                fontSize: 18,
                fontWeight: 600,
                letterSpacing: "0.06em",
                color: "#0F766E",
              }}
            >
              {site.phoneDisplay}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts,
    }
  );
}
