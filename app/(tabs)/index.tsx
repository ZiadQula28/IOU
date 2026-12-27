import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  LayoutAnimation,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SyncStatus } from "@/components/sync-status";
import { COLORS } from "@/constants/colors";
import { useAuth } from "@/lib/auth";
import { useData } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { confirmAsync, shareText } from "@/lib/dialogs";
import { formatJOD, roundMoney } from "@/lib/money";
import { nameKey, toTitleCase } from "@/lib/names";
import type { Debt } from "@/lib/pending-changes";

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type PersonGroup = {
  key: string;
  name: string;
  total: number;
  items: Debt[];
};

/** Open (unpaid) debts grouped by person, most recent first. */
function groupOpenDebts(debts: Debt[]): PersonGroup[] {
  const groups = new Map<string, PersonGroup>();
  for (const debt of debts) {
    if (debt.is_paid || debt.amount <= 0) continue;
    const key = nameKey(debt.borrower_name);
    let group = groups.get(key);
    if (!group) {
      group = { key, name: toTitleCase(debt.borrower_name), total: 0, items: [] };
      groups.set(key, group);
    }
    group.items.push(debt);
    group.total = roundMoney(group.total + debt.amount);
  }
  return [...groups.values()];
}

function reminderMessage(group: PersonGroup): string {
  const firstName = group.name.split(" ")[0];
  const lines = group.items.map((debt) => {
    const what = debt.description ? ` — ${debt.description}` : "";
    return `• ${formatJOD(debt.amount)}${what} (${formatDate(debt.due_date)})`;
  });
  return (
    `Hi ${firstName}, just a friendly reminder about the ${formatJOD(group.total)} you owe me:\n` +
    `${lines.join("\n")}\n\nThanks!`
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { debts, profile, initialLoading, reachable, lastSyncedAt, refresh, clearDebt } =
    useData();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [refreshing, setRefreshing] = useState(false);

  // Fetch the latest data whenever this tab is shown.
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  const groups = useMemo(() => groupOpenDebts(debts), [debts]);
  const grandTotal = groups.reduce((sum, group) => roundMoney(sum + group.total), 0);
  const displayName = profile?.full_name || user?.email?.split("@")[0] || "";

  const toggleExpand = (key: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh({ force: true });
    setRefreshing(false);
  };

  const handleMarkPaid = async (debt: Debt, personName: string) => {
    const confirmed = await confirmAsync(
      "Clear this loan?",
      `Mark ${personName}'s ${formatJOD(debt.amount)} loan as fully paid?`,
      "Yes, clear it"
    );
    if (confirmed) clearDebt(debt.id);
  };

  const renderGroup = ({ item }: { item: PersonGroup }) => {
    const isExpanded = Boolean(expanded[item.key]);
    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          {/* LEFT: tap the person to add another debt for them */}
          <TouchableOpacity
            style={styles.headerLeft}
            activeOpacity={0.6}
            accessibilityLabel={`Add another debt for ${item.name}`}
            onPress={() =>
              router.push({
                pathname: "/add-debt",
                params: { prefilledName: item.name },
              })
            }
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {item.name.charAt(0).toUpperCase()}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.personName} numberOfLines={1}>
                {item.name}
              </Text>
              <View style={styles.debtMeta}>
                <Text style={styles.itemCount}>
                  {item.items.length} {item.items.length === 1 ? "loan" : "loans"}
                </Text>
                {item.items.some((debt) => debt.pending) && (
                  <Ionicons
                    name="cloud-upload-outline"
                    size={13}
                    color={COLORS.warning}
                    accessibilityLabel="Has changes not synced yet"
                  />
                )}
              </View>
            </View>
          </TouchableOpacity>

          {/* RIGHT: tap to expand / collapse their loans */}
          <TouchableOpacity
            style={styles.headerRight}
            activeOpacity={0.6}
            onPress={() => toggleExpand(item.key)}
            hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
            accessibilityLabel={isExpanded ? "Hide loans" : "Show loans"}
          >
            <Text style={styles.personTotal}>{formatJOD(item.total)}</Text>
            <Ionicons
              name={isExpanded ? "chevron-up" : "chevron-down"}
              size={20}
              color={COLORS.textFaint}
            />
          </TouchableOpacity>
        </View>

        {isExpanded && (
          <View style={styles.itemsList}>
            {item.items.map((debt) => (
              <View key={debt.id} style={styles.debtItem}>
                <View style={styles.debtLeft}>
                  <TouchableOpacity
                    onPress={() => handleMarkPaid(debt, item.name)}
                    accessibilityLabel="Mark as fully paid"
                    hitSlop={8}
                  >
                    <Ionicons name="ellipse-outline" size={24} color="#ccc" />
                  </TouchableOpacity>

                  <View style={styles.debtDetails}>
                    <Text style={styles.debtReason}>
                      {debt.description || "No description"}
                    </Text>
                    <View style={styles.debtMeta}>
                      <Text style={styles.debtDate}>{formatDate(debt.due_date)}</Text>
                      {debt.pending && (
                        <View style={styles.pendingTag}>
                          <Ionicons name="cloud-upload-outline" size={12} color={COLORS.warning} />
                          <Text style={styles.pendingText}>Not synced</Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>

                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.debtAmount}>{formatJOD(debt.amount)}</Text>
                  <TouchableOpacity
                    style={styles.miniPayButton}
                    onPress={() =>
                      router.push({
                        pathname: "/pay-debt",
                        params: { debtId: debt.id },
                      })
                    }
                  >
                    <Text style={styles.miniPayText}>PAY PART</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}

            <View style={styles.cardActions}>
              <TouchableOpacity
                style={styles.cardAction}
                onPress={() =>
                  router.push({
                    pathname: "/receive-payment",
                    params: { person: item.key },
                  })
                }
              >
                <Ionicons name="cash-outline" size={16} color={COLORS.success} />
                <Text style={[styles.cardActionText, { color: COLORS.success }]}>
                  Receive payment
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.cardAction}
                onPress={() => shareText(reminderMessage(item))}
              >
                <Ionicons name="paper-plane-outline" size={16} color={COLORS.primary} />
                <Text style={styles.cardActionText}>Send reminder</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.topBar}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <Text style={styles.greeting}>Welcome back,</Text>
          <Text style={styles.username} numberOfLines={1}>
            {displayName}
          </Text>
        </View>

        <View style={styles.totalBadge}>
          <Text style={styles.totalLabel}>TOTAL OWED</Text>
          <Text style={styles.totalValue}>{formatJOD(grandTotal)}</Text>
        </View>
      </View>

      <SyncStatus />

      {initialLoading ? (
        <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 50 }} />
      ) : (
        <FlatList
          data={groups}
          keyExtractor={(group) => group.key}
          renderItem={renderGroup}
          contentContainerStyle={{ paddingBottom: 100, flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
          ListEmptyComponent={
            !lastSyncedAt && !reachable ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="cloud-offline-outline" size={64} color="#ddd" />
                <Text style={styles.emptyText}>Couldn&apos;t load your debts</Text>
                <Text style={styles.emptySubText}>
                  Connect to the internet once so they can be saved on this device.
                </Text>
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                <Ionicons name="wallet-outline" size={64} color="#ddd" />
                <Text style={styles.emptyText}>Nobody owes you anything!</Text>
                <Text style={styles.emptySubText}>Tap + to add a new IOU.</Text>
              </View>
            )
          }
        />
      )}

      <TouchableOpacity
        style={styles.fab}
        onPress={() => router.push("/add-debt")}
        accessibilityLabel="Add a new debt"
      >
        <Ionicons name="add" size={32} color="#fff" />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: 20,
    paddingBottom: 0,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  greeting: { fontSize: 14, color: COLORS.textMuted },
  username: { fontSize: 22, fontWeight: "bold", color: COLORS.text },
  totalBadge: {
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderRadius: 12,
    alignItems: "flex-end",
    elevation: 5,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  totalLabel: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  totalValue: { color: "#fff", fontSize: 18, fontWeight: "bold" },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    marginBottom: 15,
    overflow: "hidden",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 15,
  },
  headerLeft: { flexDirection: "row", alignItems: "center", flex: 1 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primarySoft,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  avatarText: { color: COLORS.primary, fontWeight: "bold", fontSize: 18 },
  personName: { fontSize: 16, fontWeight: "600", color: COLORS.text },
  itemCount: { fontSize: 12, color: COLORS.textFaint },
  headerRight: { alignItems: "flex-end", paddingLeft: 10 },
  personTotal: {
    fontSize: 16,
    fontWeight: "bold",
    color: COLORS.text,
    marginBottom: 4,
  },
  itemsList: {
    backgroundColor: "#fafafa",
    borderTopWidth: 1,
    borderTopColor: "#f0f0f0",
  },
  debtItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  debtLeft: { flexDirection: "row", alignItems: "center", flex: 1 },
  debtDetails: { marginLeft: 15, flex: 1 },
  debtReason: { fontSize: 14, color: COLORS.text, fontWeight: "500" },
  debtMeta: { flexDirection: "row", alignItems: "center", marginTop: 2, gap: 8 },
  debtDate: { fontSize: 12, color: COLORS.textFaint },
  pendingTag: { flexDirection: "row", alignItems: "center", gap: 3 },
  pendingText: { fontSize: 11, color: COLORS.warning, fontWeight: "600" },
  debtAmount: { fontSize: 14, fontWeight: "bold", color: COLORS.text },
  cardActions: { flexDirection: "row" },
  cardAction: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
  },
  cardActionText: { color: COLORS.primary, fontWeight: "600", fontSize: 14 },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    opacity: 0.8,
    paddingHorizontal: 30,
    paddingBottom: 60,
  },
  emptyText: { fontSize: 18, fontWeight: "600", color: COLORS.text, marginTop: 20 },
  emptySubText: {
    fontSize: 14,
    color: COLORS.textFaint,
    marginTop: 8,
    textAlign: "center",
  },
  fab: {
    position: "absolute",
    bottom: 30,
    right: 20,
    backgroundColor: COLORS.primary,
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    elevation: 5,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  miniPayButton: {
    backgroundColor: COLORS.primarySoft,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    marginTop: 4,
  },
  miniPayText: {
    color: COLORS.primary,
    fontWeight: "700",
    fontSize: 10,
  },
});
