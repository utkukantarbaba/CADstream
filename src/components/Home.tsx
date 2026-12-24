"use client";
import { useState } from "react";
import { Projects } from "@/components/Projects";
import { SignInPage } from "@/components/SignInPage";
import { TeamGate } from "@/components/TeamGate";
import { TeamSplash } from "@/components/TeamHero";
import { useSession } from "@/lib/useSession";

/** The start page: the team's projects for members, the sign-in form for everyone else */
export function Home() {
  const session = useSession();
  // A password reset link can land here; useSession then sends the user on to pick a new password
  const [recovery] = useState(() => typeof window !== "undefined" && window.location.hash.includes("type=recovery"));
  if (session === undefined || recovery) return <TeamSplash />;
  if (!session) return <SignInPage />;
  return <TeamGate><Projects /></TeamGate>;
}
