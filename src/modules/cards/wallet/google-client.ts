import { signRs256Jwt } from "@/lib/jwt";
import { GOOGLE_WALLET_SCOPE, type ServiceAccount } from "./google";

/**
 * A small Google Wallet REST client for generic classes and objects, signed in
 * as the service account. `fetch` and the clock are passed in for tests.
 */

const API = "https://walletobjects.googleapis.com/walletobjects/v1";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const TOKEN_LIFETIME_S = 3600;
/** Fetch a new token this long before the old one runs out. */
const TOKEN_MARGIN_MS = 60_000;
const ALREADY_EXISTS = 409;

export class GoogleWalletError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "GoogleWalletError";
  }
}

export interface GoogleWalletClientDeps {
  account: ServiceAccount;
  fetch: typeof fetch;
  /** Milliseconds since the epoch. */
  now: () => number;
}

export interface GoogleWalletClient {
  /** Creates the class; an existing one is kept as it is. */
  upsertClass<T extends { id: string }>(walletClass: T): Promise<void>;
  /** Creates the object, or replaces it whole if it exists. */
  upsertObject<T extends { id: string }>(object: T): Promise<void>;
}

interface Token {
  value: string;
  expiresAt: number;
}

function tokenResponse(body: unknown): { accessToken: string; expiresIn: number } | null {
  if (typeof body !== "object" || body === null) return null;
  const { access_token: accessToken, expires_in: expiresIn } = body as Record<
    string,
    unknown
  >;
  return typeof accessToken === "string" && typeof expiresIn === "number"
    ? { accessToken, expiresIn }
    : null;
}

export function createGoogleWalletClient(
  deps: GoogleWalletClientDeps,
): GoogleWalletClient {
  // A promise, so calls that start together share one token request.
  let token: Promise<Token> | null = null;

  async function requestToken(): Promise<Token> {
    const iat = Math.floor(deps.now() / 1000);
    const assertion = signRs256Jwt(
      {
        iss: deps.account.clientEmail,
        scope: GOOGLE_WALLET_SCOPE,
        aud: TOKEN_URL,
        iat,
        exp: iat + TOKEN_LIFETIME_S,
      },
      deps.account.privateKey,
    );
    const response = await deps.fetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }).toString(),
    });
    const body = tokenResponse(await response.json().catch(() => null));
    if (!response.ok || !body) {
      throw new GoogleWalletError(
        "Google refused the access token request.",
        response.status,
      );
    }
    return { value: body.accessToken, expiresAt: deps.now() + body.expiresIn * 1000 };
  }

  async function accessToken(): Promise<string> {
    const current = token ? await token.catch(() => null) : null;
    if (current && deps.now() < current.expiresAt - TOKEN_MARGIN_MS) return current.value;
    if (!token || current) token = requestToken();
    const pending = token;
    try {
      return (await pending).value;
    } catch (error: unknown) {
      // A refused request is not kept: the next call asks again.
      if (token === pending) token = null;
      throw error;
    }
  }

  async function call(method: string, path: string, body: unknown): Promise<Response> {
    return deps.fetch(`${API}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${await accessToken()}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(body),
    });
  }

  function failed(what: string, response: Response): GoogleWalletError {
    return new GoogleWalletError(`Google Wallet ${what} failed.`, response.status);
  }

  return {
    async upsertClass(walletClass) {
      const response = await call("POST", "/genericClass", walletClass);
      if (!response.ok && response.status !== ALREADY_EXISTS) {
        throw failed("class insert", response);
      }
    },
    async upsertObject(object) {
      const inserted = await call("POST", "/genericObject", object);
      if (inserted.ok) return;
      if (inserted.status !== ALREADY_EXISTS) throw failed("object insert", inserted);
      const updated = await call(
        "PUT",
        `/genericObject/${encodeURIComponent(object.id)}`,
        object,
      );
      if (!updated.ok) throw failed("object update", updated);
    },
  };
}
