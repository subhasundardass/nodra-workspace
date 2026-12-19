import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthService } from "./auth";
import type { AuthUser, AuthUserRepository } from "./types";
import type { SessionManager } from "./session";

vi.mock("./password", () => ({
  verifyPassword: vi.fn().mockResolvedValue(true),
}));

const user: AuthUser = {
  id: "user-1",
  username: "seller",
  email: "seller@example.com",
  passwordHash: "hash",
  active: true,
};

describe("AuthService login session cleanup", () => {
  beforeEach(() => vi.clearAllMocks());

  it("revokes the created session when the session-created hook fails", async () => {
    const users: AuthUserRepository = {
      findByUsername: vi.fn().mockResolvedValue(user),
      findById: vi.fn(),
      updateLoginMetadata: vi.fn(),
    };
    const sessions = {
      create: vi.fn().mockResolvedValue({
        token: "one-time-token",
        session: {
          subject: { type: "User", id: user.id },
          expiresAt: new Date("2030-01-01T00:00:00.000Z"),
        },
      }),
      destroy: vi.fn().mockResolvedValue(undefined),
    };
    const hookError = new Error("hook failed");
    const auth = new AuthService(
      users,
      sessions as unknown as SessionManager,
      vi.fn().mockRejectedValue(hookError),
    );

    await expect(
      auth.login({ username: user.username, password: "password" }),
    ).rejects.toBe(hookError);
    expect(sessions.destroy).toHaveBeenCalledWith("one-time-token");
    expect(users.updateLoginMetadata).not.toHaveBeenCalled();
  });

  it("preserves the hook error if session cleanup also fails", async () => {
    const users: AuthUserRepository = {
      findByUsername: vi.fn().mockResolvedValue(user),
      findById: vi.fn(),
      updateLoginMetadata: vi.fn(),
    };
    const sessions = {
      create: vi.fn().mockResolvedValue({
        token: "one-time-token",
        session: {
          subject: { type: "User", id: user.id },
          expiresAt: new Date("2030-01-01T00:00:00.000Z"),
        },
      }),
      destroy: vi.fn().mockRejectedValue(new Error("redis unavailable")),
    };
    const hookError = new Error("hook failed");
    const auth = new AuthService(
      users,
      sessions as unknown as SessionManager,
      vi.fn().mockRejectedValue(hookError),
    );
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(
      auth.login({ username: user.username, password: "password" }),
    ).rejects.toBe(hookError);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
