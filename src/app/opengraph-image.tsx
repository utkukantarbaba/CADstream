import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "CADstream: the live 3D view of your team's Onshape design";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Social share card (link previews in chats and social media) */
export default async function OgImage() {
  const [hero, icon] = await Promise.all([
    readFile(join(process.cwd(), "public/screens/hero-gearbox-v7.jpg")),
    readFile(join(process.cwd(), "src/app/icon.svg")),
  ]);
  const heroSrc = `data:image/jpeg;base64,${hero.toString("base64")}`;
  const iconSrc = `data:image/svg+xml;base64,${icon.toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: "#141518", color: "white", fontFamily: "sans-serif" }}>
        { }
        <img src={heroSrc} width={1260} height={630} style={{ position: "absolute", right: -260, top: 0 }} alt="" />
        <div style={{ position: "absolute", top: 0, left: 0, width: 1200, height: 630, display: "flex", backgroundImage: "linear-gradient(90deg, rgb(20,21,24) 0%, rgb(20,21,24) 30%, rgba(20,21,24,0.7) 50%, rgba(20,21,24,0) 72%)" }} />
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 8, background: "#4aff28", display: "flex" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 72px", width: 720, position: "relative" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            { }
            <img src={iconSrc} width={64} height={64} alt="" />
            <div style={{ display: "flex", fontSize: 40, fontWeight: 700, letterSpacing: -1 }}>
              CAD<span style={{ color: "#4aff28" }}>stream</span>
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 62, fontWeight: 700, lineHeight: 1.08, marginTop: 40, letterSpacing: -2 }}>
            The live 3D view of your team&apos;s CAD
          </div>
          <div style={{ display: "flex", fontSize: 26, color: "#c4c7cc", marginTop: 24, lineHeight: 1.35 }}>
            Follow your Onshape design as it changes and pin feedback right on the parts.
          </div>
        </div>
      </div>
    ),
    size,
  );
}
