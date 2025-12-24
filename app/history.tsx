import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../lib/supabase";

type Debt = {
  id: string;
  borrower_name: string;
  amount: number;
  description: string;
  due_date: string;
  is_paid: boolean;
};

export default function HistoryScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [historySections, setHistorySections] = useState<
    { title: string; data: Debt[] }[]
  >([]);

  useEffect(() => {
    fetchHistory();
  }, []);

  async function fetchHistory() {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    // Fetch ALL items where is_paid is TRUE
    const { data, error } = await supabase
      .from("debts")
      .select("*")
      .eq("user_id", user.id)
      .eq("is_paid", true)
      .order("due_date", { ascending: false });

    if (data) processHistory(data);
    setLoading(false);
  }

  function processHistory(debts: Debt[]) {
    // Group by Name for cleaner history
    const grouped = debts.reduce((acc, debt) => {
      if (!acc[debt.borrower_name]) {
        acc[debt.borrower_name] = [];
      }
      acc[debt.borrower_name].push(debt);
      return acc;
    }, {} as Record<string, Debt[]>);

    const sections = Object.keys(grouped).map((name) => ({
      title: name,
      data: grouped[name],
    }));

    setHistorySections(sections);
  }

  const renderItem = ({ item }: { item: Debt }) => (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.desc}>
            {item.description || "No description"}
          </Text>
          <Text style={styles.date}>
            {new Date(item.due_date).toLocaleDateString()}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          {/* Show Partial Payments in Green, Debts in Black */}
          <Text
            style={[styles.amount, item.amount < 0 && { color: "#16a34a" }]}
          >
            {item.amount < 0 ? "Partial Pay" : ""} $
            {Math.abs(item.amount).toFixed(2)}
          </Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>PAID / CLEARED</Text>
          </View>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#333" />
        </TouchableOpacity>
        <Text style={styles.title}>Transaction History</Text>
      </View>

      {loading ? (
        <ActivityIndicator color="#088F8F" style={{ marginTop: 20 }} />
      ) : historySections.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="time-outline" size={64} color="#ccc" />
          <Text style={styles.emptyText}>No history yet.</Text>
        </View>
      ) : (
        <SectionList
          sections={historySections}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          renderSectionHeader={({ section: { title } }) => (
            <Text style={styles.sectionHeader}>{title}</Text>
          )}
          contentContainerStyle={{ padding: 20 }}
          stickySectionHeadersEnabled={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f5f7fa" },
  header: {
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  backBtn: { marginRight: 15 },
  title: { fontSize: 20, fontWeight: "bold" },
  sectionHeader: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#088F8F",
    marginTop: 20,
    marginBottom: 10,
  },
  card: {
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
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  desc: { fontSize: 16, fontWeight: "600", color: "#333" },
  date: { fontSize: 12, color: "#999", marginTop: 4 },
  amount: { fontSize: 16, fontWeight: "bold", color: "#333", marginBottom: 4 },
  badge: {
    backgroundColor: "#dcfce7",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: "flex-end",
  },
  badgeText: { color: "#166534", fontSize: 10, fontWeight: "bold" },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    opacity: 0.7,
  },
  emptyText: { marginTop: 10, fontSize: 16, color: "#666" },
});
