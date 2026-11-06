import { Alert, Platform, Share } from "react-native";

/**
 * Cross-platform dialogs.
 *
 * React Native's `Alert.alert` does nothing at all on the web, which meant
 * confirmations (e.g. "Clear this loan?") and error messages silently never
 * appeared in the browser version. On the web we use the browser's built-in
 * dialogs instead.
 */

export function showAlert(title: string, message?: string) {
  if (Platform.OS === "web") {
    window.alert(message ? `${title}\n\n${message}` : title);
    return;
  }
  Alert.alert(title, message);
}

export function confirmAsync(
  title: string,
  message: string,
  confirmText = "OK",
  destructive = false
): Promise<boolean> {
  if (Platform.OS === "web") {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        {
          text: confirmText,
          style: destructive ? "destructive" : "default",
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}

/**
 * Opens the share sheet (WhatsApp, Messages, …). Browsers without the Web
 * Share API get the text copied to the clipboard instead.
 */
export async function shareText(message: string) {
  if (Platform.OS === "web" && typeof navigator !== "undefined") {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: message });
      } catch {
        // The user closed the share sheet — nothing to do.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(message);
      showAlert("Copied", "The reminder was copied. Paste it in a chat.");
    } catch {
      showAlert("Couldn't share", message);
    }
    return;
  }
  await Share.share({ message });
}
