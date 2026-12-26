import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";

const keyLength = 64;
const cost = 16_384;

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, { N: cost, r: 8, p: 1 }, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derivedKey = await deriveKey(password, salt);
  return `scrypt$${cost}$${salt.toString("hex")}$${derivedKey.toString("hex")}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [algorithm, encodedCost, encodedSalt, encodedHash] = encoded.split("$");
  if (algorithm !== "scrypt" || encodedCost !== String(cost)
    || !/^[a-f\d]{32}$/i.test(encodedSalt ?? "")
    || !/^[a-f\d]{128}$/i.test(encodedHash ?? "")) {
    return false;
  }

  const salt = Buffer.from(encodedSalt, "hex");
  const expected = Buffer.from(encodedHash, "hex");
  const actual = await deriveKey(password, salt);
  return timingSafeEqual(actual, expected);
}
