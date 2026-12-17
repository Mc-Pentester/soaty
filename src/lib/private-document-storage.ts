import { createHash, createHmac } from "node:crypto";

const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);

type StorageConfig = { endpoint: URL; bucket: string; region: string; accessKey: string; secretKey: string };

function config(): StorageConfig {
  const endpointValue = process.env.DOCUMENT_STORAGE_ENDPOINT;
  const bucket = process.env.DOCUMENT_STORAGE_BUCKET;
  const accessKey = process.env.DOCUMENT_STORAGE_ACCESS_KEY_ID;
  const secretKey = process.env.DOCUMENT_STORAGE_SECRET_ACCESS_KEY;
  const region = process.env.DOCUMENT_STORAGE_REGION || "auto";
  if (!endpointValue || !bucket || !accessKey || !secretKey) throw new Error("DOCUMENT_STORAGE_NOT_CONFIGURED");
  const endpoint = new URL(endpointValue);
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new Error("DOCUMENT_STORAGE_CONFIGURATION_INVALID");
  }
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/i.test(bucket)) throw new Error("DOCUMENT_STORAGE_CONFIGURATION_INVALID");
  return { endpoint, bucket, region, accessKey, secretKey };
}

function hmac(key: Buffer | string, value: string) {
  return createHmac("sha256", key).update(value, "utf8").digest();
}
function sha256(value: Uint8Array) {
  return createHash("sha256").update(value).digest("hex");
}
function encodedPath(path: string) {
  return path.split("/").map((part) => encodeURIComponent(part)).join("/");
}

function signedRequest(method: "PUT" | "GET" | "DELETE", key: string, body?: Uint8Array, contentType = "application/octet-stream") {
  const settings = config();
  if (!key || key.startsWith("/") || key.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new Error("INVALID_STORAGE_KEY");
  }
  const url = new URL(settings.endpoint);
  const prefix = url.pathname.replace(/\/$/, "");
  url.pathname = prefix + "/" + encodedPath(settings.bucket + "/" + key);
  url.search = "";
  const payloadHash = sha256(body ?? new Uint8Array());
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const canonicalHeaders = "content-type:" + contentType + "\nhost:" + url.host + "\nx-amz-content-sha256:" + payloadHash + "\nx-amz-date:" + amzDate + "\n";
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = [method, url.pathname, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const scope = dateStamp + "/" + settings.region + "/s3/aws4_request";
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, createHash("sha256").update(canonicalRequest).digest("hex")].join("\n");
  const dateKey = hmac("AWS4" + settings.secretKey, dateStamp);
  const regionKey = hmac(dateKey, settings.region);
  const serviceKey = hmac(regionKey, "s3");
  const signingKey = hmac(serviceKey, "aws4_request");
  const signature = createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");
  const authorization = "AWS4-HMAC-SHA256 Credential=" + settings.accessKey + "/" + scope + ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;
  return {
    url: url.toString(),
    init: {
      method,
      headers: {
        Authorization: authorization,
        "Content-Type": contentType,
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate,
      },
      ...(method === "PUT" ? { body: Buffer.from(body ?? new Uint8Array()) } : {}),
      cache: "no-store" as RequestCache,
    } satisfies RequestInit,
  };
}

export function validateExpenseDocument(bytes: Uint8Array, declaredType: string) {
  if (bytes.byteLength < 8 || bytes.byteLength > MAX_DOCUMENT_BYTES || !ALLOWED_TYPES.has(declaredType)) return false;
  if (declaredType === "application/pdf") return Buffer.from(bytes.subarray(0, 5)).toString("ascii") === "%PDF-";
  if (declaredType === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return bytes[0] === 0x89 && Buffer.from(bytes.subarray(1, 4)).toString("ascii") === "PNG" && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
}

export function safeDocumentName(name: string) {
  const normalized = name.normalize("NFKC").replace(/[\/\\]/g, "_").replace(/[\u0000-\u001f\u007f]/g, "").trim();
  const base = normalized.slice(-160);
  return base && base !== "." && base !== ".." ? base : "justificatif";
}

export async function putPrivateDocument(key: string, bytes: Uint8Array, contentType: string) {
  const request = signedRequest("PUT", key, bytes, contentType);
  const response = await fetch(request.url, request.init);
  if (!response.ok) throw new Error("DOCUMENT_STORAGE_WRITE_FAILED");
}

export async function getPrivateDocument(key: string) {
  const request = signedRequest("GET", key);
  const response = await fetch(request.url, request.init);
  if (!response.ok) throw new Error(response.status === 404 ? "DOCUMENT_NOT_FOUND" : "DOCUMENT_STORAGE_READ_FAILED");
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_DOCUMENT_BYTES) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error("DOCUMENT_STORAGE_OBJECT_TOO_LARGE");
  }
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_DOCUMENT_BYTES) {
        await reader.cancel();
        throw new Error("DOCUMENT_STORAGE_OBJECT_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

export async function deletePrivateDocument(key: string) {
  const request = signedRequest("DELETE", key);
  const response = await fetch(request.url, request.init);
  if (!response.ok && response.status !== 404) throw new Error("DOCUMENT_STORAGE_DELETE_FAILED");
}


export function validateBeneficiaryPhoto(bytes: Uint8Array, declaredType: string) {
  const maxBytes = 5 * 1024 * 1024;
  if (bytes.byteLength < 12 || bytes.byteLength > maxBytes) return false;
  if (declaredType === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (declaredType === "image/png") return bytes[0] === 0x89 && Buffer.from(bytes.subarray(1, 4)).toString("ascii") === "PNG" && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  if (declaredType === "image/webp") return Buffer.from(bytes.subarray(0, 4)).toString("ascii") === "RIFF" && Buffer.from(bytes.subarray(8, 12)).toString("ascii") === "WEBP";
  return false;
}
