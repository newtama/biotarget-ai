import { createHash } from "crypto";
import { existsSync } from "fs";
import { mkdir, readFile, unlink, writeFile } from "fs/promises";
import { dirname, join } from "path";
import { sanitizeFilename } from "@/lib/storage";

/**
 * Private artifact storage for research data.
 *
 * Local development uses `.data/artifacts` (never served by Next). Each object
 * is content-addressed by SHA-256 and scoped by project, so two uploads of the
 * same bytes deduplicate naturally. Production swaps this module for an S3/R2
 * driver with the same interface; access is always checked before a signed URL
 * or stream is returned.
 */

const ROOT = join(process.cwd(), ".data", "artifacts");

export interface SavedArtifact {
  key: string;
  sha256: string;
  bytes: number;
  filename: string;
}

export async function saveArtifact(
  projectId: string,
  filename: string,
  buffer: Buffer
): Promise<SavedArtifact> {
  const safe = sanitizeFilename(filename);
  const hash = createHash("sha256").update(buffer).digest("hex");
  const key = `${projectId}/${hash.slice(0, 2)}/${hash}-${safe}`;
  const path = join(ROOT, key);
  await mkdir(dirname(path), { recursive: true });
  if (!existsSync(path)) await writeFile(path, buffer);
  return { key, sha256: hash, bytes: buffer.length, filename: safe };
}

export function artifactPath(key: string): string {
  const normalized = key.replace(/\\/g, "/");
  if (normalized.includes("..") || normalized.startsWith("/")) {
    throw new Error("Invalid artifact key");
  }
  return join(ROOT, normalized);
}

export async function readArtifact(key: string): Promise<Buffer> {
  return readFile(artifactPath(key));
}

export async function deleteArtifact(key: string): Promise<void> {
  const path = artifactPath(key);
  if (existsSync(path)) await unlink(path);
}

export function artifactExists(key: string): boolean {
  try {
    return existsSync(artifactPath(key));
  } catch {
    return false;
  }
}

export async function saveJsonArtifact(
  projectId: string,
  filename: string,
  value: unknown
): Promise<SavedArtifact> {
  return saveArtifact(
    projectId,
    filename,
    Buffer.from(`${JSON.stringify(value, null, 2)}\n`, "utf8")
  );
}
