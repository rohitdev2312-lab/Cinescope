export type AuthAccount = {
  id: string;
  username: string;
  email: string;
  role: "user" | "admin";
  isActive: boolean;
  tokenVersion: number;
  passwordHash?: string;
};

export type AuthRepository = {
  createUser(input: { username: string; email: string; passwordHash: string }): Promise<AuthAccount>;
  findByEmail(email: string): Promise<AuthAccount | null>;
  findById(id: string): Promise<AuthAccount | null>;
  setPasswordReset(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  consumePasswordReset(tokenHash: string, now: Date, passwordHash: string): Promise<string | null>;
  incrementTokenVersion(userId: string): Promise<void>;
};

export type PublicUser = Pick<AuthAccount, "id" | "username" | "email" | "role">;

export function toPublicUser(account: AuthAccount): PublicUser {
  return {
    id: account.id,
    username: account.username,
    email: account.email,
    role: account.role,
  };
}
