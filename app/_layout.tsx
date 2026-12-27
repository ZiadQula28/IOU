import { DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ActivityIndicator, Platform, StyleSheet, View } from "react-native";
import "react-native-reanimated";

import { UpdateBanner } from "@/components/update-banner";
import { COLORS } from "@/constants/colors";
import { AuthProvider, useAuth } from "@/lib/auth";
import { DataProvider } from "@/lib/data";
import { registerServiceWorker } from "@/lib/service-worker";

export const unstable_settings = {
  anchor: "(tabs)",
};

// Web only: lets the installed app open without internet.
registerServiceWorker();

export default function RootLayout() {
  // All screens are designed in light colours, so we always use the light
  // navigation theme (otherwise the tab bar turned dark in dark mode while
  // the screens stayed light).
  return (
    <ThemeProvider value={DefaultTheme}>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
      <StatusBar style="dark" />
    </ThemeProvider>
  );
}

function RootNavigator() {
  const { status, user } = useAuth();

  if (status === "loading") {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  const signedIn = status === "signedIn";

  return (
    <DataProvider userId={user?.id ?? null}>
      <View style={styles.frame}>
        <Stack screenOptions={{ headerShown: false }}>
          {/* Only reachable when logged in… */}
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="add-debt" options={{ presentation: "modal" }} />
            <Stack.Screen name="pay-debt" options={{ presentation: "modal" }} />
            <Stack.Screen name="receive-payment" options={{ presentation: "modal" }} />
          </Stack.Protected>

          {/* …and the login/sign-up screens only when logged out. */}
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="auth" />
          </Stack.Protected>
        </Stack>
      </View>
      <UpdateBanner />
    </DataProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: COLORS.background,
  },
  // On a wide desktop browser, keep the app phone-width and centred.
  frame:
    Platform.OS === "web"
      ? { flex: 1, width: "100%", maxWidth: 640, alignSelf: "center" }
      : { flex: 1 },
});
