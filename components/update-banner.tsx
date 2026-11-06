import { Ionicons } from "@expo/vector-icons";
import { Platform, StyleSheet, Text, TouchableOpacity } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS } from "@/constants/colors";
import { useUpdateReady } from "@/lib/service-worker";

/** Web only: offers a reload once a newly deployed version has downloaded. */
export function UpdateBanner() {
  const updateReady = useUpdateReady();
  const insets = useSafeAreaInsets();
  if (Platform.OS !== "web" || !updateReady) return null;

  return (
    <TouchableOpacity
      style={[styles.banner, { top: insets.top + 10 }]}
      onPress={() => window.location.reload()}
      accessibilityRole="button"
    >
      <Ionicons name="refresh" size={16} color="#fff" />
      <Text style={styles.text}>New version available — tap to update</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  text: { color: "#fff", fontWeight: "600", fontSize: 14 },
});
