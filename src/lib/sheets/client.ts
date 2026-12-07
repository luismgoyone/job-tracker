import { JWT } from "google-auth-library";

const GOOGLE_API = "https://sheets.googleapis.com/v4/spreadsheets";

export class SheetsError extends Error {
  override name = "SheetsError";
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

let jwt: JWT | undefined;

function apiBase() {
  return process.env.SHEETS_API_URL || GOOGLE_API;
}

function sheetId() {
  const id = process.env.GOOGLE_SHEET_ID;
  if (!id) throw new Error("GOOGLE_SHEET_ID is not set");
  return id;
}

/** Service-account token for the real API. The mock server used in tests takes any token. */
async function accessToken(): Promise<string> {
  if (apiBase() !== GOOGLE_API) return "test-token";
  if (!jwt) {
    const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
    const key = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;
    if (!email || !key) throw new Error("Google service account env vars are not set");
    jwt = new JWT({
      email,
      // Hosts that don't expand "\n" in env values pass it through literally.
      key: key.replace(/\\n/g, "\n"),
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });
  }
  const { token } = await jwt.getAccessToken();
  if (!token) throw new Error("Google did not return an access token");
  return token;
}

/** `path` is appended to `<api>/<sheetId>`, e.g. "/values/…" or ":batchUpdate". */
export async function sheetsFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${apiBase()}/${sheetId()}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });
  if (!res.ok)
    throw new SheetsError(res.status, `Google Sheets ${res.status}: ${await res.text()}`);
  return res.json() as Promise<T>;
}

/** A1 range for a tab, quoted so tab names with spaces work. */
export function range(tab: string, cells?: string): string {
  return encodeURIComponent(cells ? `'${tab}'!${cells}` : `'${tab}'`);
}

/** Column letter for a 0-based index: 0 → A, 25 → Z, 26 → AA. */
export function columnLetter(index: number): string {
  let n = index + 1;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}
