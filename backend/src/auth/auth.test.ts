import assert from "node:assert/strict";
import { describe, it } from "node:test";
import request from "supertest";
import { createApp } from "../app.ts";
import type { AuthAccount, AuthRepository } from "./repository.ts";
import type { PasswordResetMailer } from "./router.ts";

class MemoryAuthRepository implements AuthRepository {
  accounts = new Map<string, AuthAccount>();
  resetHashes = new Map<string, string>();
  resetExpiries = new Map<string, Date>();
  nextId = 1;

  async createUser(input: { username: string; email: string; passwordHash: string }): Promise<AuthAccount> {
    if ([...this.accounts.values()].some((account) => account.email === input.email
      || account.username.toLowerCase() === input.username.toLowerCase())) {
      throw Object.assign(new Error("duplicate"), { code: 11000 });
    }
    const account: AuthAccount = {
      id: String(this.nextId++),
      username: input.username,
      email: input.email,
      role: "user",
      isActive: true,
      tokenVersion: 0,
      passwordHash: input.passwordHash,
    };
    this.accounts.set(account.id, account);
    return account;
  }

  async findByEmail(email: string): Promise<AuthAccount | null> {
    return [...this.accounts.values()].find((account) => account.email === email) ?? null;
  }

  async findById(id: string): Promise<AuthAccount | null> {
    return this.accounts.get(id) ?? null;
  }

  async setPasswordReset(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    this.resetHashes.set(userId, tokenHash);
    this.resetExpiries.set(userId, expiresAt);
  }

  async consumePasswordReset(tokenHash: string, now: Date, passwordHash: string): Promise<string | null> {
    for (const [userId, savedHash] of this.resetHashes) {
      const expiry = this.resetExpiries.get(userId);
      if (savedHash === tokenHash && expiry && expiry > now) {
        const account = this.accounts.get(userId);
        if (!account) return null;
        account.passwordHash = passwordHash;
        account.tokenVersion += 1;
        this.resetHashes.delete(userId);
        this.resetExpiries.delete(userId);
        return userId;
      }
    }
    return null;
  }

  async incrementTokenVersion(userId: string): Promise<void> {
    const account = this.accounts.get(userId);
    if (account) account.tokenVersion += 1;
  }
}

function authApp(repository: AuthRepository, mailer?: PasswordResetMailer) {
  return createApp({
    auth: {
      repository,
      mailer,
      jwtSecret: "test-secret-with-more-than-thirty-two-bytes",
      frontendUrl: "http://localhost:5173",
      secureCookies: true,
    },
  });
}

describe("authentication API", () => {
  it("creates password hashes, issues secure cookies, protects profile, and revokes sessions on logout", async () => {
    const repository = new MemoryAuthRepository();
    const app = authApp(repository);
    const signup = await request(app).post("/api/auth/signup").send({
      username: "CinemaFan",
      email: "FILM@example.com",
      password: "a secure password",
    });

    assert.equal(signup.status, 201);
    assert.equal(signup.body.user.email, "film@example.com");
    assert.equal(signup.body.user.passwordHash, undefined);
    assert.match(signup.headers["set-cookie"][0], /HttpOnly/);
    assert.match(signup.headers["set-cookie"][0], /SameSite=None/);
    assert.match(signup.headers["set-cookie"][0], /Secure/);
    const account = [...repository.accounts.values()][0];
    assert.ok(account.passwordHash);
    assert.notEqual(account.passwordHash, "a secure password");

    const cookie = signup.headers["set-cookie"][0].split(";")[0];
    const profile = await request(app).get("/api/auth/me").set("Cookie", cookie);
    assert.equal(profile.status, 200);
    assert.equal(profile.body.user.username, "CinemaFan");

    const logout = await request(app).post("/api/auth/logout").set("Cookie", cookie);
    assert.equal(logout.status, 204);
    const revokedProfile = await request(app).get("/api/auth/me").set("Cookie", cookie);
    assert.equal(revokedProfile.status, 401);

    const login = await request(app).post("/api/auth/login").send({
      email: "film@example.com",
      password: "a secure password",
    });
    assert.equal(login.status, 200);
    const incorrectLogin = await request(app).post("/api/auth/login").send({
      email: "film@example.com",
      password: "incorrect password",
    });
    assert.equal(incorrectLogin.status, 401);
  });

  it("uses a generic login error and rejects invalid signup input", async () => {
    const app = authApp(new MemoryAuthRepository());
    const invalidLogin = await request(app).post("/api/auth/login").send({
      email: "missing@example.com",
      password: "incorrect password",
    });
    assert.equal(invalidLogin.status, 401);
    assert.equal(invalidLogin.body.error.code, "INVALID_CREDENTIALS");

    const invalidSignup = await request(app).post("/api/auth/signup").send({
      username: "x",
      email: "not-an-email",
      password: "short",
    });
    assert.equal(invalidSignup.status, 400);
    assert.equal(invalidSignup.body.error.code, "INVALID_REQUEST");
  });

  it("sends a one-time hashed reset token and updates the password", async () => {
    const repository = new MemoryAuthRepository();
    const account = await repository.createUser({
      username: "FilmFan",
      email: "fan@example.com",
      passwordHash: "initial-hash",
    });
    let resetUrl = "";
    const mailer: PasswordResetMailer = {
      sendPasswordReset: async (_email, url) => { resetUrl = url; },
    };
    const app = authApp(repository, mailer);

    const resetRequest = await request(app).post("/api/auth/forgot-password")
      .send({ email: "fan@example.com" });
    assert.equal(resetRequest.status, 202);
    assert.match(resetRequest.body.message, /If an account exists/);
    const token = new URL(resetUrl).searchParams.get("token");
    assert.ok(token);
    assert.notEqual(repository.resetHashes.get(account.id), token);

    const resetResponse = await request(app).post("/api/auth/reset-password").send({
      token,
      password: "a different password",
    });
    assert.equal(resetResponse.status, 200);
    assert.equal(repository.resetHashes.has(account.id), false);
    assert.ok(repository.accounts.get(account.id)?.passwordHash !== "initial-hash");

    const secondUse = await request(app).post("/api/auth/reset-password").send({
      token,
      password: "another different password",
    });
    assert.equal(secondUse.status, 400);
    assert.equal(secondUse.body.error.code, "RESET_TOKEN_INVALID");
  });

  it("does not reveal account existence when asking for a reset link", async () => {
    const repository = new MemoryAuthRepository();
    await repository.createUser({
      username: "KnownUser",
      email: "one@example.com",
      passwordHash: "hash",
    });
    const sent: string[] = [];
    const app = authApp(repository, {
      sendPasswordReset: async (email) => { sent.push(email); },
    });
    const known = await request(app).post("/api/auth/forgot-password").send({ email: "one@example.com" });
    const unknown = await request(app).post("/api/auth/forgot-password").send({ email: "two@example.com" });
    assert.equal(known.status, 202);
    assert.equal(unknown.status, 202);
    assert.equal(known.body.message, unknown.body.message);
    assert.deepEqual(sent, ["one@example.com"]);
  });

  it("reports password-reset email configuration as unavailable", async () => {
    const response = await request(authApp(new MemoryAuthRepository()))
      .post("/api/auth/forgot-password")
      .send({ email: "fan@example.com" });
    assert.equal(response.status, 503);
    assert.equal(response.body.error.code, "EMAIL_NOT_CONFIGURED");
  });
});
