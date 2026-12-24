"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { StartPage } from "@/components/StartPage";
import { TeamSplash } from "@/components/TeamHero";
import { useSession } from "@/lib/useSession";

function Login() {
  const m = useSearchParams().get("mode");
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session) router.replace("/projects");
  }, [session, router]);
  if (session) return <TeamSplash />;
  return <StartPage session={session} mode={m === "signup" || m === "forgot" ? m : "signin"} />;
}

export default function LoginPage() {
  return (
    <Suspense fallback={<TeamSplash />}>
      <Login />
    </Suspense>
  );
}
