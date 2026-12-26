import { User } from "../database/models/accounts.ts";
import type { AuthAccount, AuthRepository } from "./repository.ts";

function accountFromDocument(document: {
  _id: { toString(): string };
  username: string;
  email: string;
  role: "user" | "admin";
  isActive: boolean;
  tokenVersion: number;
  passwordHash?: string;
}): AuthAccount {
  return {
    id: document._id.toString(),
    username: document.username,
    email: document.email,
    role: document.role,
    isActive: document.isActive,
    tokenVersion: document.tokenVersion,
    ...(document.passwordHash ? { passwordHash: document.passwordHash } : {}),
  };
}

export const mongoAuthRepository: AuthRepository = {
  async createUser(input) {
    const user = await User.create(input);
    return accountFromDocument(user);
  },
  async findByEmail(email) {
    const user = await User.findOne({ email }).select("+passwordHash");
    return user ? accountFromDocument(user) : null;
  },
  async findById(id) {
    const user = await User.findById(id);
    return user ? accountFromDocument(user) : null;
  },
  async setPasswordReset(userId, tokenHash, expiresAt) {
    await User.updateOne({ _id: userId }, {
      $set: { passwordResetTokenHash: tokenHash, passwordResetExpiresAt: expiresAt },
    });
  },
  async consumePasswordReset(tokenHash, now, passwordHash) {
    const user = await User.findOneAndUpdate({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: now },
    }, {
      $set: { passwordHash },
      $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 },
      $inc: { tokenVersion: 1 },
    }, { new: false }).select("_id");
    return user?._id.toString() ?? null;
  },
  async incrementTokenVersion(userId) {
    await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
  },
};
