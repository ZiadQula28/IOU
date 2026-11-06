import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "@/constants/colors";
import { useData } from "@/lib/data";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Small banner that explains offline mode / unsynced changes. */
export function SyncStatus() {
  const { reachable, pendingCount, syncing, syncProblem, dismissSyncProblem } =
    useData();

  if (syncProblem) {
    return (
      <View style={[styles.banner, styles.danger]}>
        <Ionicons name="alert-circle" size={18} color={COLORS.danger} />
        <Text style={[styles.text, { color: COLORS.danger }]}>{syncProblem}</Text>
        <TouchableOpacity onPress={dismissSyncProblem} hitSlop={10}>
          <Text style={[styles.action, { color: COLORS.danger }]}>Dismiss</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!reachable) {
    return (
      <View style={[styles.banner, styles.warning]}>
        <Ionicons name="cloud-offline-outline" size={18} color={COLORS.warning} />
        <Text style={[styles.text, { color: COLORS.warning }]}>
          {pendingCount > 0
            ? `Offline — ${plural(pendingCount, "change")} will sync when you're back online.`
            : "Offline — showing your saved data."}
        </Text>
      </View>
    );
  }

  if (pendingCount > 0) {
    return (
      <View style={[styles.banner, styles.info]}>
        <Ionicons name="sync" size={18} color={COLORS.primary} />
        <Text style={[styles.text, { color: COLORS.primary }]}>
          {syncing
            ? `Saving ${plural(pendingCount, "change")}…`
            : `${plural(pendingCount, "change")} waiting to sync.`}
        </Text>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  warning: { backgroundColor: COLORS.warningSoft },
  info: { backgroundColor: COLORS.primarySoft },
  danger: { backgroundColor: COLORS.dangerSoft },
  text: { flex: 1, fontSize: 13, fontWeight: "500" },
  action: { fontSize: 13, fontWeight: "700" },
});
