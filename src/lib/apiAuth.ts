import { auth } from "../firebase";

/**
 * Builds JSON request headers with the signed-in Firebase user's ID token
 * so backend API endpoints can verify identity and permissions server-side.
 */
export async function getAuthHeaders(
  includeJsonContentType = true
): Promise<Record<string, string>> {
  const headers: Record<string, string> = includeJsonContentType
    ? { "Content-Type": "application/json" }
    : {};

  try {
    const idToken =
      auth.currentUser && auth.currentUser.emailVerified
        ? await auth.currentUser.getIdToken()
        : "";
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
  } catch {
    // Leave Authorization header absent; server will reject protected routes cleanly.
  }

  return headers;
}
