import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/** ENCRYPTION_KEY ortam değişkeninden 32 baytlık anahtar türetir. */
function key(secret = process.env.ENCRYPTION_KEY): Buffer {
  if (!secret || secret.length < 16) {
    throw new Error("ENCRYPTION_KEY en az 16 karakter olmalı");
  }
  return createHash("sha256").update(secret).digest();
}

/** AES-256-GCM ile şifreler; çıktı: iv.tag.ciphertext (base64url) */
export function encrypt(plain: string, secret?: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, enc].map((b) => b.toString("base64url")).join(".");
}

export function decrypt(payload: string, secret?: string): string {
  const [iv, tag, enc] = payload.split(".").map((p) => Buffer.from(p, "base64url"));
  if (!iv || !tag || !enc) throw new Error("Geçersiz şifreli veri");
  const decipher = createDecipheriv("aes-256-gcm", key(secret), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8");
}
