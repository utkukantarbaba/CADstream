"use client";
import { useEffect } from "react";

/** Last-resort error page, used when the whole layout fails; plain styles so it always renders */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#edeef0", color: "#18181b" }}>
        <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <div style={{ maxWidth: 480, textAlign: "center" }}>
            <h1 style={{ fontSize: 24, margin: 0 }}>CADstream could not load this page</h1>
            <p style={{ color: "#52525b" }}>Reload to try again. If it keeps happening, send us the details below.</p>
            <p style={{ fontFamily: "monospace", fontSize: 12, background: "#fff", padding: "8px 12px", borderRadius: 8, wordBreak: "break-word" }}>
              {error.message || "Unknown error"}{error.digest ? ` · digest ${error.digest}` : ""}
            </p>
            <button onClick={() => reset()} style={{ marginTop: 12, padding: "8px 16px", borderRadius: 6, border: 0, background: "#18181b", color: "#fff", fontWeight: 600, cursor: "pointer" }}>
              Try again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full reload is wanted when the layout itself failed */}
            <a href="/" style={{ marginLeft: 8, color: "#18181b" }}>Home</a>
          </div>
        </main>
      </body>
    </html>
  );
}
