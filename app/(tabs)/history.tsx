import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SyncStatus } from "@/components/sync-status";
import { COLORS } from "@/constants/colors";
import { useData } from "@/lib/data";
import { formatDate, parseStoredDate } from "@/lib/dates";
import { formatJOD, roundMoney } from "@/lib/money";
import { nameKey, toTitleCase } from "@/lib/names";
import type { Debt } from "@/lib/pending-changes";

type Section = {
  key: string;
  title: string;
  collected: number;
  data: Debt[];
};

/**
 * Money you got back from a history row:
 *  - a payment receipt (negative amount) → the payment
 *  - a cleared loan → what was still owed when you cleared it
 */
const collectedFrom = (row: Debt) => Math.abs(row.amount);

function buildHistory(debts: Debt[]) {
  const time = (row: Debt) => parseStoredDate(row.due_date).getTime() || 0;
  const paid = debts.filter((d) => d.is_paid).sort((a, b) => time(b) - time(a));

  const sections = new Map<string, Section>();
  let totalCollected = 0;
  for (const row of paid) {
    const key = nameKey(row.borrower_name);
    let section = sections.get(key);
    if (!section) {
      section = { key, title: toTitleCase(row.borrower_name), collected: 0, data: [] };
      sections.set(key, section);
    }
    section.data.push(row);
    section.collected = roundMoney(section.collected + collectedFrom(row));
    totalCollected = roundMoney(totalCollected + collectedFrom(row));
  }
  return { sections: [...sections.values()], totalCollected };
}

function HistoryRow({ item }: { item: Debt }) {
  const isPayment = item.amount < 0;
  // Loans paid off through "PAY PART" end up with ~0 left on them. (Older
  // versions of the app could leave up to 0.01 behind.)
  const settledByPayments = !isPayment && item.amount <= 0.01;

  const icon = isPayment ? "arrow-down-circle" : "checkmark-circle";
  const iconColor = isPayment ? COLORS.success : COLORS.primary;
  const title = isPayment ? "Payment received" : item.description || "No description";
  const subtitle = isPayment
    ? formatDate(item.due_date)
    : `Lent ${formatDate(item.due_date)}`;

  return (
    <View style={styles.card}>
      <Ionicons name={icon} size={26} color={iconColor} style={{ marginRight: 12 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.desc}>{title}</Text>
        <View style={styles.metaRow}>
          <Text style={styles.date}>{subtitle}</Text>
          {item.pending && <Text style={styles.pendingText}>· Not synced</Text>}
        </View>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        {isPayment ? (
          <Text style={[styles.amount, { color: COLORS.success }]}>
            +{formatJOD(-item.amount)}
          </Text>
        ) : settledByPayments ? null : (
          <Text style={styles.amount}>{formatJOD(item.amount)}</Text>
        )}
        {!isPayment && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {settledByPayments ? "PAID IN FULL" : "CLEARED"}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

export default function HistoryScreen() {
  const { debts, initialLoading, refresh } = useData();
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  const { sections, totalCollected } = useMemo(() => buildHistory(debts), [debts]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh({ force: true });
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Transaction History</Text>
        {sections.length > 0 && (
          <Text style={styles.subtitle}>
            You&apos;ve been paid back {formatJOD(totalCollected)} in total
          </Text>
        )}
      </View>

      <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
        <SyncStatus />
      </View>

      {initialLoading ? (
        <ActivityIndicator color={COLORS.primary} style={{ marginTop: 20 }} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <HistoryRow item={item} />}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <Text style={styles.sectionTotal}>
                Paid back {formatJOD(section.collected)}
              </Text>
            </View>
          )}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20, flexGrow: 1 }}
          stickySectionHeadersEnabled={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="time-outline" size={64} color="#ccc" />
              <Text style={styles.emptyText}>No history yet.</Text>
              <Text style={styles.emptySubText}>
                Payments and cleared loans will show up here.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    padding: 20,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: { fontSize: 24, fontWeight: "bold", color: COLORS.text },
  subtitle: { fontSize: 14, color: COLORS.textMuted, marginTop: 4 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginTop: 12,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 18, fontWeight: "bold", color: COLORS.primary },
  sectionTotal: { fontSize: 13, fontWeight: "600", color: COLORS.textMuted },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    padding: 15,
    borderRadius: 12,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  desc: { fontSize: 16, fontWeight: "600", color: COLORS.text },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 },
  date: { fontSize: 12, color: COLORS.textFaint },
  pendingText: { fontSize: 11, color: COLORS.warning, fontWeight: "600" },
  amount: { fontSize: 16, fontWeight: "bold", color: COLORS.text, marginBottom: 4 },
  badge: {
    backgroundColor: COLORS.successSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: "flex-end",
  },
  badgeText: { color: COLORS.successText, fontSize: 10, fontWeight: "bold" },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    opacity: 0.7,
    paddingBottom: 60,
  },
  emptyText: { marginTop: 10, fontSize: 16, color: COLORS.textMuted },
  emptySubText: { marginTop: 6, fontSize: 13, color: COLORS.textFaint },
});
