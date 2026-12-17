import { describe, expect, it } from "vitest";
import { generateAPIKey } from "./api-key";

describe("generateAPIKey", () => {
  it("generates keys and secrets with the configured lengths", () => {
    const pair = generateAPIKey({
      prefix: "test",
      keyLength: 24,
      secretLength: 40,
    });

    expect(pair.key).toMatch(/^test_[A-Za-z0-9]{24}$/);
    expect(pair.secret).toMatch(/^[A-Za-z0-9]{40}$/);
  });

  it("uses the default configuration", () => {
    const pair = generateAPIKey();

    expect(pair.key).toMatch(/^nodra_[A-Za-z0-9]{32}$/);
    expect(pair.secret).toMatch(/^[A-Za-z0-9]{32}$/);
  });
});
