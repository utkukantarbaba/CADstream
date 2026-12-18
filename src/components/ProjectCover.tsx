import { TeamLogo } from "@/components/TeamLogo";

/**
 * Top of a project card: a small picture of the robot on a CAD-style grid, with the project logo
 * in the corner. The picture is saved the first time a member opens the latest model, so it costs
 * no Onshape API calls. Until then the grid shows the logo (or a cube) in the middle.
 */
export function ProjectCover({ name, logoUrl, previewUrl, teamNumber, badge }: {
  name: string;
  logoUrl?: string | null;
  previewUrl?: string | null;
  teamNumber?: number | null;
  /** Shown in the top-right corner, e.g. "3 open" */
  badge?: React.ReactNode;
}) {
  return (
    <div className="relative h-40 overflow-hidden border-b border-neutral-200 bg-[linear-gradient(180deg,#eef0f2_0%,#d3d7dc_100%)]">
      {/* Faint CAD grid, like the 3D viewer's floor */}
      <div aria-hidden className="absolute inset-0 opacity-70 [background-image:linear-gradient(#c9cdd2_1px,transparent_1px),linear-gradient(90deg,#c9cdd2_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_75%)]" />
      {previewUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={previewUrl} alt={`3D preview of ${name}`} loading="lazy"
          className="absolute inset-0 h-full w-full object-contain p-3 drop-shadow-[0_10px_12px_rgba(0,0,0,0.18)] transition duration-300 group-hover:scale-[1.04]" />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
          {logoUrl ? <TeamLogo name={name} url={logoUrl} size={60} className="shadow-md ring-1 ring-black/10" /> : <Cube />}
          <span className="text-[11px] text-neutral-400">Preview appears after the model is opened</span>
        </div>
      )}
      {previewUrl && (
        <span className="absolute bottom-2.5 left-3 flex items-center gap-2">
          <TeamLogo name={name} url={logoUrl} size={30} className="shadow-sm ring-2 ring-white" />
        </span>
      )}
      {teamNumber ? <span className="chip absolute left-3 top-3 shadow-sm">FRC #{teamNumber}</span> : null}
      {badge && <span className="absolute right-3 top-3">{badge}</span>}
    </div>
  );
}

function Cube() {
  return (
    <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="#a9adb3" strokeWidth="1.1" strokeLinejoin="round" aria-hidden>
      <path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z" />
      <path d="m3 7 9 5 9-5M12 12v10" />
    </svg>
  );
}
