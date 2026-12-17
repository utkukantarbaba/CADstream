"use client";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";
import { TopBar } from "@/components/TopBar";

function LoginInner() {
  const m = useSearchParams().get("mode");
  const mode = m === "signup" ? "signup" : m === "forgot" ? "forgot" : "signin";
  return <AuthForm key={mode} initialMode={mode} />;
}

export default function LoginPage() {
  return (
    <div className="min-h-full">
      <TopBar />
      <main className="flex justify-center px-4 py-16">
        <Suspense>
          <LoginInner />
        </Suspense>
      </main>
    </div>
  );
}
