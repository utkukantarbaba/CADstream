import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { beforeAll, describe, expect, it } from "vitest";
import { STEPS } from "@/lib/migrate";

// Runs the real schema and every migration in an in-memory Postgres, with stand-ins for the Supabase parts.
const SUPABASE = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create schema storage;
  create table auth.users (id uuid primary key default gen_random_uuid());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  create table storage.buckets (id text primary key, name text, public boolean);
  create table storage.objects (id uuid, bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
  create publication supabase_realtime;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;
/** v17 closes the site; everything before it is the open site */
const GATE = 16;
const id = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;
const [OWNER, MATE, OUTSIDER, NEW, LATE] = [id(1), id(2), id(3), id(4), id(5)];

async function open() {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  await db.exec(SUPABASE);
  await db.exec(readFileSync("supabase/schema.sql", "utf8"));
  for (const u of [OWNER, MATE, OUTSIDER, NEW, LATE]) await db.query("insert into auth.users values ($1)", [u]);
  return db;
}
async function migrate(db: PGlite, from: number, to: number) {
  for (const step of STEPS.slice(from, to)) for (const stmt of step) await db.exec(stmt);
}
/** Runs a query the way the browser does: as this user, with row-level security */
async function as<T = Record<string, unknown>>(db: PGlite, user: string, sql: string, args: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('app.uid', $1, true)", [user]);
    await tx.exec("set local role authenticated");
    return (await tx.query<T>(sql, args)).rows;
  });
}
const create = (db: PGlite, user: string, name: string, num: number | null = null) =>
  as<{ id: string; slug: string; invite_code: string }>(db, user, "select * from create_team($1, $2::int, 'x')", [name, num]).then((r) => r[0]);
const isMember = (db: PGlite, user: string) => as<{ m: boolean }>(db, user, "select is_site_member() m").then((r) => r[0].m);

describe("a site that was open to everyone, closed to the team", () => {
  let db: PGlite;
  let main: { id: string; invite_code: string };
  let other: { id: string; invite_code: string };
  let community: { id: string; invite_code: string };
  beforeAll(async () => {
    db = await open();
    await migrate(db, 0, GATE);
    main = await create(db, OWNER, "X-SHARC", 6838);
    other = await create(db, OUTSIDER, "Other team", 1);
    community = (await as<{ id: string; invite_code: string }>(db, OWNER, "select * from create_community('X-SHARC', '', 'x')"))[0];
    await as(db, OWNER, "select set_team_community($1, $2)", [main.id, community.id]);
    await as(db, OUTSIDER, "insert into notes (team_id, author_id, author_name, body) values ($1, $2, 'x', 'hello')", [other.id, OUTSIDER]);
    await migrate(db, GATE, STEPS.length);
  }, 60_000);

  it("keeps the team in", async () => {
    expect(await isMember(db, OWNER)).toBe(true);
    expect(await as(db, OWNER, "select id from teams")).toEqual([{ id: main.id }]);
  });

  it("shows other accounts nothing, and deletes nothing", async () => {
    expect(await isMember(db, OUTSIDER)).toBe(false);
    for (const t of ["teams", "team_members", "notes", "communities", "community_members"]) {
      expect(await as(db, OUTSIDER, `select 1 from ${t}`), t).toEqual([]);
    }
    expect((await db.query("select 1 from notes where team_id = $1", [other.id])).rows).toHaveLength(1);
    expect((await db.query("select 1 from teams where id = $1", [other.id])).rows).toHaveLength(1);
  });

  it("does not let other accounts write or create", async () => {
    await expect(create(db, OUTSIDER, "Again")).rejects.toThrow("team members only");
    await expect(as(db, OUTSIDER, "select create_community('Again', '', 'x')")).rejects.toThrow("team members only");
    await expect(as(db, OUTSIDER, "insert into notes (team_id, author_id, author_name, body) values ($1, $2, 'x', 'hi')", [other.id, OUTSIDER])).rejects.toThrow(/row-level security/);
    await expect(as(db, OUTSIDER, "select is_site_user($1)", [OWNER])).rejects.toThrow(/permission denied/);
    await expect(as(db, OUTSIDER, "update site_team set team_id = $1", [other.id])).rejects.toThrow(/permission denied/);
  });

  it("refuses the code of a project outside the team, and keeps no membership", async () => {
    await expect(as(db, NEW, "select join_team($1, 'x')", [other.invite_code])).rejects.toThrow("invite code not found");
    expect((await db.query("select 1 from team_members where user_id = $1", [NEW])).rows).toEqual([]);
  });

  it("lets people in with the project code or the community code", async () => {
    await as(db, MATE, "select join_team($1, 'x')", [main.invite_code]);
    expect(await isMember(db, MATE)).toBe(true);
    await as(db, NEW, "select join_community($1, 'x')", [community.invite_code]);
    expect(await isMember(db, NEW)).toBe(true);
    expect(await as(db, NEW, "select id from teams")).toEqual([{ id: main.id }]);
  });

  it("gives every member every team project, also new ones and through any project's code", async () => {
    const practice = await create(db, NEW, "Practice robot");
    for (const u of [OWNER, MATE, NEW]) {
      expect((await as<{ id: string }>(db, u, "select id from teams")).map((t) => t.id).sort()).toEqual([main.id, practice.id].sort());
    }
    expect((await db.query<{ role: string }>("select role from team_members where team_id = $1 and user_id = $2", [practice.id, NEW])).rows).toEqual([{ role: "owner" }]);
    await as(db, LATE, "select join_team($1, 'x')", [practice.invite_code]);
    expect(await as(db, LATE, "select id from teams")).toHaveLength(2);
  });

  it("takes access away when someone is removed", async () => {
    // NEW also owns a project, which must not keep the door open
    for (const u of [MATE, NEW]) {
      await as(db, OWNER, "delete from team_members where team_id = $1 and user_id = $2", [main.id, u]);
      expect(await isMember(db, u)).toBe(false);
      expect(await as(db, u, "select id from teams")).toEqual([]);
    }
    expect(await isMember(db, OWNER)).toBe(true);
  });
});

it("a team that never made a community: members keep access, side projects stay private", async () => {
  const db = await open();
  await migrate(db, 0, GATE);
  const main = await create(db, OWNER, "X-SHARC", 6838);
  await as(db, MATE, "select join_team($1, 'x')", [main.invite_code]);
  const side = await create(db, OWNER, "Side project");
  await migrate(db, GATE, STEPS.length);
  expect(await as(db, MATE, "select id from teams")).toEqual([{ id: main.id }]);
  expect(await as(db, OWNER, "select id from teams")).toHaveLength(2);
  const season = await create(db, MATE, "2027 Robot");
  const seen = (await as<{ id: string }>(db, OWNER, "select id from teams")).map((t) => t.id);
  expect(seen).toContain(season.id);
  expect(seen).toContain(side.id);
}, 60_000);

it("on an empty database the first project becomes the team", async () => {
  const db = await open();
  await migrate(db, 0, STEPS.length);
  const first = await create(db, OWNER, "First");
  await expect(create(db, OUTSIDER, "Second")).rejects.toThrow("team members only");
  await as(db, MATE, "select join_team($1, 'x')", [first.invite_code]);
  expect(await isMember(db, MATE)).toBe(true);
}, 60_000);

it("stops instead of locking everyone out when the team's project is not found", async () => {
  const db = await open();
  await migrate(db, 0, GATE);
  await create(db, OWNER, "Something else");
  await expect(migrate(db, GATE, STEPS.length)).rejects.toThrow("site team not found");
}, 60_000);
