import { describe, expect, it } from "vitest";
import { ensurePasswordHash, verifyPassword } from "./password";

describe("password hashing", () => {
  it("creates an Argon2id hash and verifies the original password", async () => {
    const hash = await ensurePasswordHash("a-strong-test-password");

    expect(hash).toMatch(/^\$argon2id\$v=19\$/);
    await expect(verifyPassword(hash, "a-strong-test-password")).resolves.toBe(true);
    await expect(verifyPassword(hash, "wrong-password")).resolves.toBe(false);
  });

  it("does not hash an existing Argon2id hash again", async () => {
    const hash = await ensurePasswordHash("another-strong-test-password");

    await expect(ensurePasswordHash(hash)).resolves.toBe(hash);
    await expect(verifyPassword(hash, "another-strong-test-password")).resolves.toBe(true);
  });
});
