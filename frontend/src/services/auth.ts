export type AuthUser = {
  id: string;
  username: string;
  email: string;
  role: "user" | "admin";
};

type AuthResponse = { user: AuthUser };
type ErrorResponse = { error?: { message?: string } };

export class AuthRequestError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "AuthRequestError";
    this.status = status;
  }
}

async function request<T>(path: string, body?: unknown, method = "POST"): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/auth${path}`, {
      method,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new AuthRequestError("The account service could not be reached. Check the API server and try again.");
  }

  if (!response.ok) {
    let payload: ErrorResponse = {};
    try {
      payload = await response.json() as ErrorResponse;
    } catch {
      throw new AuthRequestError(`The account service returned an error (${response.status}).`, response.status);
    }
    throw new AuthRequestError(
      payload.error?.message ?? `The account service returned an error (${response.status}).`,
      response.status,
    );
  }

  if (response.status === 204) return undefined as T;
  try {
    return await response.json() as T;
  } catch {
    throw new AuthRequestError("The account service returned unreadable data.", response.status);
  }
}

export const authApi = {
  async currentUser(): Promise<AuthUser> {
    const response = await request<AuthResponse>("/me", undefined, "GET");
    return response.user;
  },
  async signUp(input: { username: string; email: string; password: string }): Promise<AuthUser> {
    return (await request<AuthResponse>("/signup", input)).user;
  },
  async signIn(input: { email: string; password: string }): Promise<AuthUser> {
    return (await request<AuthResponse>("/login", input)).user;
  },
  async signOut(): Promise<void> {
    await request<void>("/logout");
  },
  async requestPasswordReset(email: string): Promise<void> {
    await request("/forgot-password", { email });
  },
  async resetPassword(token: string, password: string): Promise<void> {
    await request("/reset-password", { token, password });
  },
};
