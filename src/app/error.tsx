"use client";
import { AlertTriangle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

/** Shown instead of a blank page when something on a page breaks; the details help us find the cause */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const details = [error.message, error.digest && `digest ${error.digest}`, typeof window !== "undefined" ? window.location.pathname : ""].filter(Boolean).join(" · ");
  return (
    <main className="flex min-h-[70vh] items-center justify-center px-6 py-16">
      <div className="max-w-lg text-center">
        <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" strokeWidth={1.75} aria-hidden />
        <h1 className="mt-3 text-2xl font-semibold tracking-tight">Something went wrong on this page</h1>
        <p className="mt-2 text-neutral-600">Try again. If it keeps happening, send us the details below so we can fix it.</p>
        <p className="mx-auto mt-4 max-w-md break-words rounded-lg bg-neutral-100 px-3 py-2 font-mono text-xs text-neutral-600">{details || "Unknown error"}</p>
        <div className="mt-6 flex items-center justify-center gap-2">
          <button className="btn-solid" onClick={() => reset()}><RotateCcw className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Try again</button>
          <Link href="/" className="btn">Home</Link>
          <a className="btn" href={`mailto:utkukantar7474@gmail.com?subject=${encodeURIComponent("CADstream error")}&body=${encodeURIComponent(details)}`}>Report it</a>
        </div>
      </div>
    </main>
  );
}
