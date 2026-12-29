import { NativeModules, PermissionsAndroid, Platform } from "react-native";

type NativeNotifMod = {
  notify?: (title: string, body: string) => void;
};

export async function requestAndroidNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  if (typeof Platform.Version === "number" && Platform.Version >= 33) {
    try {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch {
      return false;
    }
  }
  return true;
}

export function sendAndroidNotification(title: string, body: string): void {
  if (Platform.OS !== "android") return;
  const mod = (NativeModules as { MarketGridNotifications?: NativeNotifMod }).MarketGridNotifications;
  mod?.notify?.(title, body);
}
