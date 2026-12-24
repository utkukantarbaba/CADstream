import { RobotPoster } from "./RobotPoster";

/** Placeholder with the real layout while the project loads */
export function WorkspaceSkeleton({ staticBar = false }: { staticBar?: boolean }) {
  const bar = "animate-pulse rounded bg-neutral-200";
  return (
    <div className="ws flex h-screen flex-col">
      <div className="flex h-14 shrink-0 items-center gap-4 border-b border-neutral-200 bg-white px-4">
        <div className="h-7 w-7 animate-pulse rounded-md bg-neutral-200" />
        {!staticBar && <><div className={`h-4 w-32 ${bar}`} /><div className={`hidden h-4 w-24 lg:block ${bar}`} /><div className={`hidden h-4 w-24 lg:block ${bar}`} /></>}
      </div>
      <div className="flex min-h-0 flex-1 flex-col xl:flex-row">
        <section className="ws-keep relative min-h-[60vh] flex-1">
          <RobotPoster status="Opening the robot…" />
        </section>
        <aside className="hidden w-[23rem] shrink-0 flex-col gap-3 border-l border-neutral-200 bg-white p-4 xl:flex">
          <div className={`h-5 w-1/2 ${bar}`} />
          {[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-lg bg-neutral-100" />)}
        </aside>
      </div>
    </div>
  );
}
