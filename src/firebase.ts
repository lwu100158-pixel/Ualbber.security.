import { initializeApp } from "firebase/app";
import {
  Auth,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  initializeAuth,
  inMemoryPersistence,
} from "firebase/auth";
import { doc, getDocFromServer, getFirestore } from "firebase/firestore";
import { getDatabase } from "firebase/database";
import { getStorage } from "firebase/storage";
import firebaseConfig from "../firebase-applet-config.json";

export const app = initializeApp(firebaseConfig);

// Prefer localStorage / sessionStorage / in-memory persistence instead of IndexedDB
// to prevent WebKit / Safari / embedded WebView "Database is closing/hidden" errors
// when the page enters background during OAuth popups.
let initializedAuth: Auth;
try {
  initializedAuth = initializeAuth(app, {
    persistence: [
      browserLocalPersistence,
      browserSessionPersistence,
      inMemoryPersistence,
    ],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
} catch {
  initializedAuth = getAuth(app);
}

export const auth = initializedAuth;
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId || "(default)");
const resolvedDatabaseUrl =
  (firebaseConfig as { databaseURL?: string }).databaseURL ||
  (firebaseConfig.projectId
    ? `https://${firebaseConfig.projectId}-default-rtdb.firebaseio.com`
    : undefined);
export const rtdb = resolvedDatabaseUrl
  ? getDatabase(app, resolvedDatabaseUrl)
  : getDatabase(app);
export const storage = getStorage(app);

async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}

testConnection();
