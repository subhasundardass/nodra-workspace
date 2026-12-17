/**
 * API Key Authentication System
 *
 * Provides programmatic access to the API without user credentials.
 * Uses key:secret pairs with Argon2 hashing for secure storage.
 */

import { randomInt } from "node:crypto";
import { hash, verify } from "argon2";
import { AuthenticationError } from "../core/errors";

/** API Key configuration */
export interface APIKeyConfig {
  /** Key prefix (e.g., 'nodra') */
  prefix: string;
  /** Length of the random key part */
  keyLength: number;
  /** Length of the secret */
  secretLength: number;
}

/** API Key record stored in database */
export interface APIKeyRecord {
  keyHash: string;
  secretHash: string;
  userEmail: string;
  userRoles: string[];
  createdAt: Date;
  expiresAt: Date | null;
  lastUsedAt: Date | null;
  isActive: boolean;
  scopes: string[];
  description: string;
  revokedAt?: Date;
}

/** API Key pair (returned once on generation) */
export interface APIKeyPair {
  key: string;
  secret: string;
}

/** API Key storage interface */
export interface APIKeyStore {
  save(record: APIKeyRecord): Promise<void>;
  findByHash(keyHash: string): Promise<APIKeyRecord | undefined>;
  findByUser(userEmail: string): Promise<APIKeyRecord[]>;
  revoke(keyHash: string): Promise<void>;
  update(record: APIKeyRecord): Promise<void>;
}

export const DEFAULT_API_KEY_CONFIG: APIKeyConfig = {
  prefix: "nodra",
  keyLength: 32,
  secretLength: 32,
};

/** Generate a cryptographically secure random string. */
function generateRandomString(length: number): string {
  const charset =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";

  for (let i = 0; i < length; i++) {
    result += charset[randomInt(charset.length)];
  }

  return result;
}

export function generateAPIKey(
  config: APIKeyConfig = DEFAULT_API_KEY_CONFIG,
): APIKeyPair {
  const randomKey = generateRandomString(config.keyLength);
  const secret = generateRandomString(config.secretLength);

  return {
    key: `${config.prefix}_${randomKey}`,
    secret,
  };
}

export async function hashAPIKey(key: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(key);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashAPISecret(secret: string): Promise<string> {
  return hash(secret, {
    type: 2,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });
}

export async function verifyAPIKey(
  key: string,
  secret: string,
  store: APIKeyStore,
): Promise<APIKeyRecord> {
  const keyHash = await hashAPIKey(key);
  const record = await store.findByHash(keyHash);

  if (!record) {
    throw new AuthenticationError("Invalid API key");
  }

  if (!record.isActive) {
    throw new AuthenticationError("API key has been revoked");
  }

  if (record.expiresAt && record.expiresAt < new Date()) {
    throw new AuthenticationError("API key has expired");
  }

  const isValidSecret = await verify(record.secretHash, secret);

  if (!isValidSecret) {
    throw new AuthenticationError("Invalid API key");
  }

  record.lastUsedAt = new Date();
  await store.update(record);

  return record;
}

export async function revokeAPIKey(
  keyHash: string,
  store: APIKeyStore,
): Promise<void> {
  const record = await store.findByHash(keyHash);

  if (!record) {
    throw new AuthenticationError("API key not found");
  }

  await store.revoke(keyHash);
}

export async function listUserAPIKeys(
  userEmail: string,
  store: APIKeyStore,
): Promise<APIKeyRecord[]> {
  const keys = await store.findByUser(userEmail);
  return keys.filter((key) => key.isActive);
}

export async function getAPIKeyPermissions(
  keyHash: string,
  store: APIKeyStore,
): Promise<string[]> {
  const record = await store.findByHash(keyHash);

  if (!record) {
    throw new AuthenticationError("API key not found");
  }

  if (!record.isActive) {
    throw new AuthenticationError("API key has been revoked");
  }

  return record.scopes;
}

export async function rotateAPIKey(
  oldKeyHash: string,
  config: APIKeyConfig,
  store: APIKeyStore,
): Promise<APIKeyPair> {
  const oldRecord = await store.findByHash(oldKeyHash);

  if (!oldRecord) {
    throw new AuthenticationError("API key not found");
  }

  await store.revoke(oldKeyHash);

  const newKeyPair = generateAPIKey(config);

  const newRecord: APIKeyRecord = {
    keyHash: await hashAPIKey(newKeyPair.key),
    secretHash: await hashAPISecret(newKeyPair.secret),
    userEmail: oldRecord.userEmail,
    userRoles: oldRecord.userRoles,
    createdAt: new Date(),
    expiresAt: oldRecord.expiresAt,
    lastUsedAt: null,
    isActive: true,
    scopes: oldRecord.scopes,
    description: oldRecord.description,
  };

  await store.save(newRecord);

  return newKeyPair;
}
