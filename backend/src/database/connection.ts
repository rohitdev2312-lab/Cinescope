import mongoose from "mongoose";

export type DatabaseStatus = "not_configured" | "connecting" | "connected" | "disconnected";

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("MONGODB_URI is not configured on the backend.");
    this.name = "DatabaseNotConfiguredError";
  }
}

export class DatabaseConnectionError extends Error {
  constructor() {
    super("Could not connect to MongoDB. Check MONGODB_URI and Atlas network access.");
    this.name = "DatabaseConnectionError";
  }
}

export class DatabaseUnavailableError extends Error {
  constructor() {
    super("MongoDB is not connected; movie metadata could not be persisted.");
    this.name = "DatabaseUnavailableError";
  }
}

let connectionAttempt: Promise<typeof mongoose> | null = null;

export async function connectDatabase(uri = process.env.MONGODB_URI): Promise<void> {
  if (!uri) throw new DatabaseNotConfiguredError();
  if (mongoose.connection.readyState === 1) return;

  if (!connectionAttempt) {
    connectionAttempt = mongoose.connect(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10_000,
      autoIndex: process.env.NODE_ENV !== "production",
    }).catch(() => {
      connectionAttempt = null;
      throw new DatabaseConnectionError();
    });
  }

  await connectionAttempt;
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  connectionAttempt = null;
}

export function getDatabaseStatus(uri = process.env.MONGODB_URI): DatabaseStatus {
  if (!uri) return "not_configured";
  switch (mongoose.connection.readyState) {
    case 1:
      return "connected";
    case 2:
      return "connecting";
    default:
      return "disconnected";
  }
}
