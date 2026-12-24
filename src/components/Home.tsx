"use client";
import { useState } from "react";
import { StartPage } from "@/components/StartPage";
import { TeamSplash } from "@/components/TeamHero";
import { useSession } from "@/lib/useSession";

/** The start page. Nobody is sent on from here by itself: members press the button to go to the projects. */
export function Home() {
  const session = useSession();
  // A password reset link can land here; useSession then sends the user on to pick a new password
  const [recovery] = useState(() => typeof window !== "undefined" && window.location.hash.includes("type=recovery"));
  if (recovery) return <TeamSplash />;
  return <StartPage session={session} />;
}
