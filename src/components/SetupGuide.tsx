/** Step-by-step setup and common questions about the Onshape connection, on the help page */
const GUIDE: { title: string; items: React.ReactNode[] }[] = [
  {
    title: "Create your account",
    items: [
      <>Press <b>Join the team</b> at the top right and sign up with your name, email, a password and the team&apos;s invite code.</>,
      <>Your name is what teammates see next to your notes.</>,
    ],
  },
  {
    title: "Create a project",
    items: [
      <>Go to <b>My projects</b> and press <b>+ New project</b>.</>,
      <>Give it your team or robot name, for example &ldquo;X-SHARC 2027 Robot&rdquo;. You become the project owner.</>,
    ],
  },
  {
    title: "Create your Onshape API keys",
    items: [
      <>Sign in to Onshape and open the <a className="font-medium text-[var(--accent-ink)] underline" href="https://dev-portal.onshape.com/keys" target="_blank" rel="noreferrer">Onshape Developer Portal → API keys</a>.</>,
      <>Press <b>Create new API key</b> and tick <b>read</b> and <b>write</b> for your documents. CadOn uses write only to start 3D exports and set up change alerts. It never edits your CAD.</>,
      <>Copy the <b>access key</b> and the <b>secret key</b> right away. Onshape shows the secret only once.</>,
    ],
  },
  {
    title: "Connect your assembly",
    items: [
      <>In Onshape, open your robot&apos;s <b>assembly tab</b> and copy the link from the address bar.</>,
      <>In your CadOn project press <b>Onshape settings</b>, paste the link and both keys, then <b>Save and connect</b>.</>,
      <>The first 3D export takes about a minute. Every assembly in the document then shows up in the <b>Assembly</b> menu.</>,
    ],
  },
  {
    title: "Invite your team",
    items: [
      <>Open the <b>Team</b> tab on the right of your project and send the <b>invite code</b>.</>,
      <>New teammates type it when they sign up. Anyone who already has an account uses <b>My projects → Join with invite code</b>.</>,
    ],
  },
];
const FAQ = [
  {
    q: "Does it use up my Onshape API quota?",
    a: "Free and education Onshape accounts get 2,500 API calls a year. CadOn updates automatically at most once a day and an update costs about 5 calls, so a season fits easily. Creating a version in Onshape or pressing Update now refreshes right away.",
  },
  {
    q: "Will we run out of Onshape API calls?",
    a: "No. Each project uses its own Onshape keys, and CadOn plans at most 2,000 of the 2,500 yearly calls, spread over the year. Auto-updates pause if a project gets ahead of pace, and you can always upload a .glb by hand with no API calls at all.",
  },
  {
    q: "Who can see my keys?",
    a: "Nobody. Keys are encrypted on the server, never shown to members and only used to export and watch your own document. CadOn never edits your CAD.",
  },
  {
    q: "Is my CAD stored forever?",
    a: "No. CadOn keeps the latest few 3D snapshots of each assembly and deletes older files automatically.",
  },
];

export function SetupGuide() {
  return (
    <>
      <ol className="space-y-3">
        {GUIDE.map((g, i) => (
          <li key={g.title} className="flex gap-4 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-sm font-bold text-[var(--accent)]">{i + 1}</span>
            <div>
              <h3 className="font-semibold text-neutral-900">{g.title}</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-sm text-neutral-600 marker:text-neutral-300">
                {g.items.map((it, j) => <li key={j}>{it}</li>)}
              </ul>
            </div>
          </li>
        ))}
      </ol>
      {FAQ.map((f) => (
        <details key={f.q} className="group rounded-xl border border-neutral-200 p-4 open:bg-neutral-50">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold text-neutral-900">
            {f.q}<span className="text-neutral-400 transition group-open:rotate-45">+</span>
          </summary>
          <p className="mt-2 text-sm text-neutral-600">{f.a}</p>
        </details>
      ))}
    </>
  );
}
