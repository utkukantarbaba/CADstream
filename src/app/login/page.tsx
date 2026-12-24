"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { StartPage } from "@/components/StartPage";
import { useSession } from "@/lib/useSession";

function Login() {
  const m = useSearchParams().get("mode");
  const session = useSession();
  const router = useRouter();
  useEffect(() => {
    if (session) router.replace("/projects");
  }, [session, router]);
  // Already signed in: the card stays in its loading state while the projects open
  return <StartPage session={session ? undefined : session} mode={m === "signup" || m === "forgot" ? m : "signin"} />;
}

export default function LoginPage() {
  return (
    <Suspense fallback={<StartPage session={undefined} />}>
      <Login />
    </Suspense>
  );
}
