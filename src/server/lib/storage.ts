import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

export type StoredObject = { body: Buffer; contentType: string };

export interface StorageProvider {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
}

export function createStorage(env: NodeJS.ProcessEnv = process.env): StorageProvider {
  if (env.VERCEL && env.STORAGE_DRIVER !== "s3") {
    return new RefusingStorage("Submission storage must use S3 on Vercel.");
  }
  if (env.STORAGE_DRIVER === "s3") {
    return new S3Storage(env);
  }
  return new LocalStorage(env.STORAGE_LOCAL_DIR || "./uploads");
}

export class MemoryStorage implements StorageProvider {
  readonly files = new Map<string, StoredObject>();

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    this.files.set(key, { body, contentType });
  }

  async get(key: string): Promise<StoredObject | null> {
    return this.files.get(key) ?? null;
  }
}

class RefusingStorage implements StorageProvider {
  constructor(private readonly message: string) {}

  async put(): Promise<void> {
    throw new Error(this.message);
  }

  async get(): Promise<StoredObject | null> {
    throw new Error(this.message);
  }
}

class LocalStorage implements StorageProvider {
  constructor(private readonly root: string) {}

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    const file = this.safePath(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, body);
    await writeFile(`${file}.type`, contentType);
  }

  async get(key: string): Promise<StoredObject | null> {
    try {
      const file = this.safePath(key);
      const body = await readFile(file);
      const contentType = await readFile(`${file}.type`, "utf8");
      return { body, contentType };
    } catch {
      return null;
    }
  }

  private safePath(key: string): string {
    const resolved = path.resolve(this.root, key);
    const root = path.resolve(this.root);
    if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
      throw new Error("Invalid storage key");
    }
    return resolved;
  }
}

class S3Storage implements StorageProvider {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(env: NodeJS.ProcessEnv) {
    const bucket = env.S3_BUCKET;
    if (!bucket || !env.S3_REGION || !env.S3_ACCESS_KEY || !env.S3_SECRET_KEY) {
      throw new Error("S3 submission storage is not configured");
    }
    this.bucket = bucket;
    this.client = new S3Client({
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT || undefined,
      credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
    });
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
  }

  async get(key: string): Promise<StoredObject | null> {
    try {
      const response = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      const bytes = await response.Body?.transformToByteArray();
      if (!bytes) {
        return null;
      }
      return { body: Buffer.from(bytes), contentType: response.ContentType ?? "application/octet-stream" };
    } catch {
      return null;
    }
  }
}
