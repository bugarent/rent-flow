import "server-only";

import { join } from "node:path";
import { dataRoot } from "@/lib/persistent-paths";
import { mkdir, readFile, readFileForUpdate, withStoreLock, writeFile } from "@/lib/server/durable-fs";
import { MAX_ENTERED_MONEY, parseEnteredMoneyMap, type EnteredMoneyMap } from "@/lib/partners/entered-money";

const DATA_DIR = dataRoot();
const DATA_FILE = join(DATA_DIR, "partner-entered-money.json");

type StoreFile = Record<string, EnteredMoneyMap>;

function parseStore(raw: string | null): StoreFile {
  if (!raw) return {};
  const parsed = JSON.parse(raw) as unknown;
  return parsed && typeof parsed === "object" ? (parsed as StoreFile) : {};
}

export async function readPartnerEnteredMoney(partnerId: string): Promise<EnteredMoneyMap> {
  try {
    return parseEnteredMoneyMap(parseStore(await readFile(DATA_FILE, "utf8"))[partnerId]);
  } catch {
    return {};
  }
}

export async function mergePartnerEnteredMoney(partnerId: string, patch: EnteredMoneyMap): Promise<EnteredMoneyMap> {
  return withStoreLock(DATA_FILE, async () => {
    const store = parseStore(await readFileForUpdate(DATA_FILE));
    const next = { ...parseEnteredMoneyMap(store[partnerId]) };
    for (const [key, entry] of Object.entries(patch)) {
      delete next[key];
      next[key] = entry;
    }
    const keys = Object.keys(next);
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_ENTERED_MONEY))) delete next[key];
    store[partnerId] = next;
    await mkdir(DATA_DIR, { recursive: true });
    await writeFile(DATA_FILE, JSON.stringify(store), "utf8");
    return next;
  });
}
