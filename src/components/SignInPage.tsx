import { AuthForm, type AuthMode } from "@/components/AuthForm";
import { SiteFooter } from "@/components/SiteFooter";
import { TeamHero, TeamName } from "@/components/TeamHero";
import { TopBar } from "@/components/TopBar";

/** What visitors who are not signed in see: the team, its robot and the sign-in form */
export function SignInPage({ mode = "signin" }: { mode?: AuthMode }) {
  return (
    <div className="flex min-h-full flex-col bg-white">
      <TopBar />
      <TeamHero className="flex flex-1 items-center">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-6 py-14 lg:grid-cols-[1fr_24rem]">
          <div>
            <TeamName big />
            <p className="mt-4 max-w-md text-lg text-neutral-200">Our robots in live 3D, with the team&apos;s notes on every part.</p>
            <p className="mt-2 text-sm text-neutral-400">Only for team members. New here? Ask for the invite code.</p>
          </div>
          <AuthForm key={mode} initialMode={mode} />
        </div>
      </TeamHero>
      <SiteFooter />
    </div>
  );
}
