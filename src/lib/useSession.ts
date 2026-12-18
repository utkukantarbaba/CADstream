"use client";
import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/browser";

/** undefined = yükleniyor, null = giriş yok */
export function useSession() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((event, s) => {
      setSession(s);
      // A password reset link signs the user in; send them to pick a new password
      // even if Supabase redirected to another page (e.g. the Site URL).
      if (event === "PASSWORD_RECOVERY" && window.location.pathname !== "/reset-password") {
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- runs in an auth callback, not a component
        window.location.assign("/reset-password");
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return session;
}

export function displayNameOf(session: Session) {
  // Google accounts bring full_name / name instead of the display_name set at sign-up
  const meta = session.user.user_metadata as { display_name?: string; full_name?: string; name?: string };
  return meta.display_name || meta.full_name || meta.name || session.user.email?.split("@")[0] || "Member";
}
