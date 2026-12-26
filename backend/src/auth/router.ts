import { randomBytes, createHash } from "node:crypto";
import { parseCookie, stringifySetCookie } from "cookie";
import { rateLimit } from "express-rate-limit";
import { SignJWT, jwtVerify } from "jose";
import { Router, type Request, type Response, type RequestHandler } from "express";
import { z } from "zod";
import { hashPassword, verifyPassword } from "./password.ts";
import { mongoAuthRepository } from "./mongoRepository.ts";
import { toPublicUser, type AuthAccount, type AuthRepository, type PublicUser } from "./repository.ts";

const sessionCookie = "cinescope_session";
const sessionDurationSeconds = 60 * 60;
const signupSchema = z.object({
  username: z.string().trim().min(2).max(30).regex(/^[\p{L}\p{N}_-]+$/u),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(128),
});
const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});
const forgotSchema = z.object({ email: z.string().trim().email().max(254) });
const resetSchema = z.object({
  token: z.string().min(32).max(256),
  password: z.string().min(8).max(128),
});

export type PasswordResetMailer = {
  sendPasswordReset(email: string, resetUrl: string): Promise<void>;
};

export type AuthRouterOptions = {
  repository?: AuthRepository;
  mailer?: PasswordResetMailer;
  jwtSecret?: string;
  frontendUrl?: string;
  secureCookies?: boolean;
};

declare global {
  namespace Express {
    interface Locals {
      authUser?: PublicUser;
    }
  }
}

class AuthError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(
    status: number,
    code: string,
    message: string,
  ) {
    super(message);
    this.name = "AuthError";
    this.status = status;
    this.code = code;
  }
}

type SessionClaims = { sub: string; ver: number };

function signingKey(secret?: string): Uint8Array {
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new AuthError(503, "AUTH_NOT_CONFIGURED", "Authentication is not configured on this server.");
  }
  return new TextEncoder().encode(secret);
}

async function createSession(account: AuthAccount, secret: string): Promise<string> {
  return new SignJWT({ ver: account.tokenVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(account.id)
    .setIssuedAt()
    .setExpirationTime(`${sessionDurationSeconds}s`)
    .sign(signingKey(secret));
}

function sessionCookieHeader(token: string, secure: boolean): string {
  return stringifySetCookie({ name: sessionCookie, value: token,
    httpOnly: true,
    sameSite: secure ? "none" : "lax",
    secure,
    path: "/",
    maxAge: sessionDurationSeconds,
  });
}

function clearSessionCookieHeader(secure: boolean): string {
  return stringifySetCookie({ name: sessionCookie, value: "",
    httpOnly: true,
    sameSite: secure ? "none" : "lax",
    secure,
    path: "/",
    maxAge: 0,
  });
}

function resetTokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function duplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

function readSessionToken(request: Request): string | undefined {
  const cookies = parseCookie(request.headers.cookie ?? "");
  return cookies[sessionCookie];
}

async function verifiedClaims(token: string, secret: string): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, signingKey(secret), { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string" || typeof payload.ver !== "number") return null;
    return { sub: payload.sub, ver: payload.ver };
  } catch {
    return null;
  }
}

export function createRequireAuth(
  repository: AuthRepository = mongoAuthRepository,
  jwtSecret = process.env.JWT_SECRET,
): RequestHandler {
  return async (request, response, next) => {
    try {
      const token = readSessionToken(request);
      if (!token) throw new AuthError(401, "AUTH_REQUIRED", "Sign in to continue.");
      const claims = await verifiedClaims(token, jwtSecret ?? "");
      if (!claims) throw new AuthError(401, "INVALID_SESSION", "Your session is invalid or has expired.");
      const account = await repository.findById(claims.sub);
      if (!account || !account.isActive || account.tokenVersion !== claims.ver) {
        throw new AuthError(401, "INVALID_SESSION", "Your session is invalid or has expired.");
      }
      response.locals.authUser = toPublicUser(account);
      next();
    } catch (error) {
      if (error instanceof AuthError) {
        response.status(error.status).json({ error: { code: error.code, message: error.message } });
        return;
      }
      next(error);
    }
  };
}

export function createOptionalAuth(
  repository: AuthRepository = mongoAuthRepository,
  jwtSecret = process.env.JWT_SECRET,
): RequestHandler {
  return async (request, response, next) => {
    try {
      const token = readSessionToken(request);
      if (!token) {
        next();
        return;
      }
      const claims = await verifiedClaims(token, jwtSecret ?? "");
      if (!claims) {
        next();
        return;
      }
      const account = await repository.findById(claims.sub);
      if (account?.isActive && account.tokenVersion === claims.ver) {
        response.locals.authUser = toPublicUser(account);
      }
      next();
    } catch (error) {
      next(error);
    }
  };
}

function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  return schema.parse(body);
}

export function createAuthRouter(options: AuthRouterOptions = {}): Router {
  const router = Router();
  const repository = options.repository ?? mongoAuthRepository;
  const jwtSecret = options.jwtSecret ?? process.env.JWT_SECRET;
  const secureCookies = options.secureCookies ?? process.env.NODE_ENV === "production";
  const authAttemptLimit = rateLimit({
    windowMs: 15 * 60_000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  });
  const resetAttemptLimit = rateLimit({
    windowMs: 15 * 60_000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  });

  router.post("/signup", authAttemptLimit, async (request, response) => {
    const input = parseBody(signupSchema, request.body);
    signingKey(jwtSecret ?? "");
    const passwordHash = await hashPassword(input.password);
    let account: AuthAccount;
    try {
      account = await repository.createUser({
        username: input.username,
        email: input.email.toLowerCase(),
        passwordHash,
      });
    } catch (error) {
      if (duplicateKey(error)) {
        response.status(409).json({
          error: { code: "ACCOUNT_EXISTS", message: "That email or username is already in use." },
        });
        return;
      }
      throw error;
    }
    const token = await createSession(account, jwtSecret ?? "");
    response.setHeader("Set-Cookie", sessionCookieHeader(token, secureCookies));
    response.status(201).json({ user: toPublicUser(account) });
  });

  router.post("/login", authAttemptLimit, async (request, response) => {
    const input = parseBody(loginSchema, request.body);
    signingKey(jwtSecret ?? "");
    const account = await repository.findByEmail(input.email.toLowerCase());
    if (!account?.passwordHash || !account.isActive
      || !(await verifyPassword(input.password, account.passwordHash))) {
      throw new AuthError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
    }
    const token = await createSession(account, jwtSecret ?? "");
    response.setHeader("Set-Cookie", sessionCookieHeader(token, secureCookies));
    response.json({ user: toPublicUser(account) });
  });

  router.get("/me", createRequireAuth(repository, jwtSecret), (_request, response) => {
    const user = response.locals.authUser;
    if (!user) throw new AuthError(401, "AUTH_REQUIRED", "Sign in to continue.");
    response.json({ user });
  });

  router.post("/logout", async (request, response) => {
    const token = readSessionToken(request);
    if (token) {
      const claims = await verifiedClaims(token, jwtSecret ?? "");
      if (claims) await repository.incrementTokenVersion(claims.sub);
    }
    response.setHeader("Set-Cookie", clearSessionCookieHeader(secureCookies));
    response.status(204).end();
  });

  router.post("/forgot-password", resetAttemptLimit, async (request, response) => {
    const { email } = parseBody(forgotSchema, request.body);
    if (!options.mailer) {
      throw new AuthError(503, "EMAIL_NOT_CONFIGURED", "Password reset email is not configured on this server.");
    }

    const account = await repository.findByEmail(email.toLowerCase());
    if (account) {
      const token = randomBytes(32).toString("base64url");
      await repository.setPasswordReset(account.id, resetTokenHash(token), new Date(Date.now() + 30 * 60_000));
      const frontendUrl = options.frontendUrl ?? process.env.FRONTEND_URL ?? "http://localhost:5173";
      const resetUrl = new URL("/forgot-password", frontendUrl);
      resetUrl.searchParams.set("token", token);
      try {
        await options.mailer.sendPasswordReset(account.email, resetUrl.toString());
      } catch (error) {
        console.error("Password reset email delivery failed", error);
        throw new AuthError(503, "EMAIL_DELIVERY_FAILED", "Password reset email could not be sent. Please try again later.");
      }
    }
    response.status(202).json({
      message: "If an account exists for that email, password reset instructions will be sent.",
    });
  });

  router.post("/reset-password", resetAttemptLimit, async (request, response) => {
    const { token, password } = parseBody(resetSchema, request.body);
    const consumed = await repository.consumePasswordReset(
      resetTokenHash(token),
      new Date(),
      await hashPassword(password),
    );
    if (!consumed) throw new AuthError(400, "RESET_TOKEN_INVALID", "This reset link is invalid or has expired.");
    response.json({ message: "Password updated. Sign in with your new password." });
  });

  router.use((error: unknown, _request: Request, response: Response, next: (error?: unknown) => void) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    if (error instanceof z.ZodError) {
      response.status(400).json({
        error: {
          code: "INVALID_REQUEST",
          message: "Check the submitted details and try again.",
          details: error.issues.map((issue) => ({
            field: issue.path.join("."),
            message: issue.message,
          })),
        },
      });
      return;
    }
    if (error instanceof AuthError) {
      response.status(error.status).json({ error: { code: error.code, message: error.message } });
      return;
    }
    console.error("Unhandled authentication error", error);
    response.status(500).json({
      error: { code: "INTERNAL_ERROR", message: "Authentication could not complete the request." },
    });
  });

  return router;
}
