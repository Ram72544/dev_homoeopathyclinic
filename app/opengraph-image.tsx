import fs from "node:fs";
import path from "node:path";
import { ImageResponse } from "next/og";
import { site } from "@/lib/site-config";

export const alt = `${site.name} — ${site.about.doctorName}, ${site.about.credentials}`;

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = "image/png";

function getLogoDataUri(): string {
  const logoPath = path.join(process.cwd(), "public", "logo-concept-1-transparent.png");
  const buffer = fs.readFileSync(logoPath);
  return `data:image/png;base64,${buffer.toString("base64")}`;
}

export default function OpenGraphImage() {
  const logoSrc = getLogoDataUri();

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          padding: 30,
          background:
            "radial-gradient(circle at 82% 50%, rgba(229, 197, 131, 0.24) 0%, rgba(13, 40, 32, 0) 46%), radial-gradient(circle at 10% 12%, rgba(20, 143, 130, 0.28) 0%, rgba(13, 40, 32, 0) 48%), linear-gradient(135deg, #071611 0%, #0D2820 55%, #071913 100%)",
          fontFamily: "Georgia, serif",
        }}
      >
        {/* Inner Editorial Glass Frame */}
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "46px 54px",
            borderRadius: 34,
            border: "1.5px solid rgba(229, 197, 131, 0.42)",
            background: "rgba(255, 255, 255, 0.035)",
            gap: 44,
          }}
        >
          {/* Left Column: Copy & Conversion Details */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              height: "100%",
              flex: 1,
            }}
          >
            {/* Eyebrow */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                fontFamily: "sans-serif",
              }}
            >
              <div
                style={{
                  display: "flex",
                  width: 34,
                  height: 2,
                  background: "#E5C583",
                  borderRadius: 999,
                }}
              />
              <span
                style={{
                  fontSize: 15,
                  letterSpacing: "0.2em",
                  textTransform: "uppercase",
                  color: "#E5C583",
                  fontWeight: 700,
                }}
              >
                Classical Homoeopathy · New Delhi
              </span>
            </div>

            {/* Main Brand Headline & Value Proposition */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 16,
              }}
            >
              <div
                style={{
                  display: "flex",
                  fontSize: 58,
                  fontWeight: 700,
                  lineHeight: 1.08,
                  letterSpacing: "-0.02em",
                  color: "#FAF8F5",
                }}
              >
                {site.name}
              </div>

              <div
                style={{
                  display: "flex",
                  fontSize: 24,
                  lineHeight: 1.4,
                  color: "#D1DDD6",
                  fontFamily: "sans-serif",
                  fontWeight: 400,
                }}
              >
                Personal, root-cause care with safe sweet pills for children and adults.
              </div>

              {/* Compact Trust Pills */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  marginTop: 8,
                  fontFamily: "sans-serif",
                  fontSize: 15,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    padding: "8px 16px",
                    borderRadius: 999,
                    background: "rgba(229, 197, 131, 0.14)",
                    border: "1px solid rgba(229, 197, 131, 0.42)",
                    color: "#F3DFB1",
                    fontWeight: 600,
                  }}
                >
                  {site.about.credentials}
                </div>
                <div
                  style={{
                    display: "flex",
                    padding: "8px 16px",
                    borderRadius: 999,
                    background: "rgba(255, 255, 255, 0.08)",
                    border: "1px solid rgba(255, 255, 255, 0.16)",
                    color: "#E8F0EC",
                  }}
                >
                  {site.about.experience}
                </div>
                <div
                  style={{
                    display: "flex",
                    padding: "8px 16px",
                    borderRadius: 999,
                    background: "rgba(255, 255, 255, 0.08)",
                    border: "1px solid rgba(255, 255, 255, 0.16)",
                    color: "#E8F0EC",
                  }}
                >
                  Clinic &amp; Online
                </div>
              </div>
            </div>

            {/* Bottom Contact Bar */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderTop: "1px solid rgba(229, 197, 131, 0.28)",
                paddingTop: 18,
                fontFamily: "sans-serif",
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                }}
              >
                <span
                  style={{
                    fontSize: 20,
                    fontWeight: 700,
                    color: "#FAF8F5",
                  }}
                >
                  {site.about.doctorName}
                </span>
                <span
                  style={{
                    fontSize: 14,
                    color: "#A9BDB3",
                    marginTop: 2,
                  }}
                >
                  Badarpur, New Delhi · Delhi NCR
                </span>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-end",
                }}
              >
                <span
                  style={{
                    fontSize: 20,
                    fontWeight: 700,
                    color: "#E5C583",
                  }}
                >
                  {site.phoneDisplay}
                </span>
                <span
                  style={{
                    fontSize: 14,
                    color: "#A9BDB3",
                    marginTop: 2,
                  }}
                >
                  drsheetalclinic.com
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Prominent Clinic Logo Medallion */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 318,
              height: 318,
              borderRadius: 999,
              background:
                "radial-gradient(circle at 35% 30%, #FFFFFF 0%, #FAF6EE 72%, #EDE4D3 100%)",
              border: "3px solid rgba(229, 197, 131, 0.72)",
              boxShadow: "0 20px 55px rgba(0, 0, 0, 0.42)",
              flexShrink: 0,
              padding: 26,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoSrc}
              alt=""
              width={254}
              height={266}
              style={{
                width: 254,
                height: 266,
                objectFit: "contain",
              }}
            />
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
