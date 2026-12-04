import { NextResponse } from "next/server";
import { databaseUrl } from "@/lib/database-url";

/**
 * Lightweight readiness probe for load balancers / deploy checks.
 * Does not expose secrets. DB ping is best-effort and rate-limited so
 * frequent uptime checks do not keep Neon compute awake.
 */
function errorSummary(error: unknown): string {
  const err = error as { code?: string; message?: string };
  const text = `${err?.code ?? ""} ${err?.message ?? String(error)}`;
  return text.replace(/postgres(ql)?:\/\/\S+/gi, "postgres://***").trim().slice(0, 160);
}

/** `user@host` of the configured database — enough to spot a stale URL, never the password. */
function databaseTarget(): string | undefined {
  try {
    const u = new URL(databaseUrl());
    return `${decodeURIComponent(u.username)}@${u.hostname}`;
  } catch {
    return undefined;
  }
}

const PING_TTL_MS = 60_000;
type PingSnapshot = {
  at: number;
  db: "ok" | "skip" | "error";
  dbError: string;
  store: "ok" | "skip" | "error";
  storeError: string;
};
let lastPing: PingSnapshot | null = null;
let pingInflight: Promise<PingSnapshot> | null = null;

async function probe(): Promise<PingSnapshot> {
  let db: PingSnapshot["db"] = "skip";
  let dbError = "";
  let store: PingSnapshot["store"] = "skip";
  let storeError = "";
  const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

  try {
    const { prisma } = await import("@/lib/prisma");
    await prisma.$queryRaw`SELECT 1`;
    db = "ok";
  } catch (error) {
    db = "error";
    dbError = errorSummary(error);
  }

  if (hasDatabaseUrl) {
    try {
      const { pingJsonStore } = await import("@/lib/server/durable-fs");
      await pingJsonStore();
      store = "ok";
    } catch (error) {
      store = "error";
      storeError = errorSummary(error);
    }
  }

  return { at: Date.now(), db, dbError, store, storeError };
}

export async function GET() {
  const started = Date.now();
  const rawDatabaseUrl = process.env.DATABASE_URL?.trim() ?? "";
  const hasDatabaseUrl = Boolean(rawDatabaseUrl);
  const databaseUrlNeedsCleanup =
    /^DATABASE_URL\s*=/i.test(rawDatabaseUrl) || /^["']/.test(rawDatabaseUrl) || /["']$/.test(rawDatabaseUrl);

  const force = process.env.HEALTH_FORCE_DB_PING === "1";
  const fresh = lastPing && Date.now() - lastPing.at < PING_TTL_MS ? lastPing : null;
  let ping = fresh;
  if (!ping || force) {
    if (!pingInflight) {
      pingInflight = probe()
        .then((snapshot) => {
          lastPing = snapshot;
          return snapshot;
        })
        .finally(() => {
          pingInflight = null;
        });
    }
    ping = await pingInflight;
  }

  const body = {
    ok: ping.db !== "error",
    service: "rentairportcars",
    db: ping.db,
    dbError: ping.dbError || undefined,
    hasDatabaseUrl,
    dbTarget: databaseTarget(),
    databaseUrlNeedsCleanup: databaseUrlNeedsCleanup || undefined,
    store: ping.store,
    storeError: ping.storeError || undefined,
    ms: Date.now() - started,
    time: new Date().toISOString(),
    dbPingCached: Boolean(fresh) && !force,
  };

  return NextResponse.json(body, { status: body.ok ? 200 : 503 });
}
