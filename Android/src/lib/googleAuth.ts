import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Linking from "expo-linking";

export type MobileGoogleUser = {
  uid: string;
  email: string;
  name: string;
  photo: string;
  idToken: string;
};

const STORAGE_KEY = "marketgrid_google_user_v1";
const MOBILE_AUTH_URL = "https://marketgrid-one.vercel.app/mobile-auth";
const FIRESTORE_BASE =
  "https://firestore.googleapis.com/v1/projects/marketgrid-f0254/databases/(default)/documents";

export async function getStoredGoogleUser(): Promise<MobileGoogleUser | null> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MobileGoogleUser;
    return parsed?.uid ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveGoogleUser(user: MobileGoogleUser): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(user));
}

export async function clearGoogleUser(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}

export async function launchGoogleSignIn(): Promise<void> {
  await Linking.openURL(MOBILE_AUTH_URL);
}

/** Pulls the user's synced watchlist from Cloud Firestore using their Firebase ID token. */
export async function pullWatchlistFromCloud(user: MobileGoogleUser): Promise<string[] | null> {
  try {
    const res = await fetch(`${FIRESTORE_BASE}/users/${encodeURIComponent(user.uid)}`, {
      headers: { Authorization: `Bearer ${user.idToken}` },
    });
    if (!res.ok) return null;
    const doc = await res.json();
    const values = doc?.fields?.watchlist?.arrayValue?.values;
    if (!Array.isArray(values)) return null;
    const list = values
      .map((v: { stringValue?: string }) => v.stringValue)
      .filter((s: unknown): s is string => typeof s === "string" && s.length > 0);
    return list.length > 0 ? list : null;
  } catch {
    return null;
  }
}
