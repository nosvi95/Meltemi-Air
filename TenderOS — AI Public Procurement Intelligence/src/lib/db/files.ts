import "server-only";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DATA_DIR } from "./store";

/**
 * Private object storage. Files are stored under .data/files/<orgId>/ with
 * random keys; they are never served statically. Downloads go through an
 * authenticated route handler that checks organisation membership.
 * Production: Supabase Storage private buckets with org-prefixed paths + RLS.
 */
const ROOT = path.join(DATA_DIR, "files");

export function saveFile(orgId: string, buf: Buffer, ext: string) {
  if (!/^[a-z0-9-]+$/i.test(orgId)) throw new Error("Invalid organisation id");
  const key = `${orgId}/${crypto.randomUUID()}${ext.replace(/[^.a-z0-9]/gi, "")}`;
  const full = path.join(ROOT, key);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, buf);
  return { storageKey: key, sha256: crypto.createHash("sha256").update(buf).digest("hex") };
}

export function readFile(orgId: string, storageKey: string): Buffer {
  if (!storageKey.startsWith(`${orgId}/`)) throw new Error("Forbidden");
  const full = path.normalize(path.join(ROOT, storageKey));
  if (!full.startsWith(ROOT)) throw new Error("Forbidden");
  return fs.readFileSync(full);
}

export function deleteFile(orgId: string, storageKey: string) {
  if (!storageKey.startsWith(`${orgId}/`)) throw new Error("Forbidden");
  const full = path.normalize(path.join(ROOT, storageKey));
  if (full.startsWith(ROOT) && fs.existsSync(full)) fs.unlinkSync(full);
}
