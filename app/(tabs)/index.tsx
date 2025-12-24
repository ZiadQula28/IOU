import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  LayoutAnimation,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../../lib/supabase";

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type Debt = {
  id: string;
  borrower_name: string;
  amount: number;
  description: string;
  due_date: string;
  is_paid: boolean;
};

type GroupedDebt = {
  name: string;
  total: number;
  items: Debt[];
  isExpanded: boolean;
};

export default function HomeScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [groupedDebts, setGroupedDebts] = useState<GroupedDebt[]>([]);
  const [grandTotal, setGrandTotal] = useState(0);
  const [username, setUsername] = useState("User");

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [])
  );

  async function fetchData() {
    try {
      setLoading(true);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .single();
      if (profile) setUsername(profile.full_name);

      const { data: debts, error } = await supabase
        .from("debts")
        .select("*")
        .eq("user_id", user.id)
        .eq("is_paid", false)
        .order("created_at", { ascending: false });

      if (error) throw error;
      if (debts) processDebts(debts, user.id);
    } catch (error) {
      if (error instanceof Error) Alert.alert("Error", error.message);
    } finally {
      setLoading(false);
    }
  }

  function processDebts(debts: Debt[], userId: string) {
    const groups: { [key: string]: GroupedDebt } = {};
    let total = 0;

    debts.forEach((debt) => {
      // FIX 1: Normalize names (Trim spaces) to prevent "John" vs "John " duplicates
      const normalizedName = debt.borrower_name.trim();

      if (!groups[normalizedName]) {
        groups[normalizedName] = {
          name: normalizedName,
          total: 0,
          items: [],
          isExpanded: false,
        };
      }
      groups[normalizedName].items.push(debt);
      groups[normalizedName].total += debt.amount;
      total += debt.amount;
    });

    const groupsArray = Object.values(groups);

    // FIX 2: Check for Zero Balance.
    // If grouped total is <= 0 (floating point tolerance), auto-archive it.
    groupsArray.forEach((group) => {
      if (group.total <= 0.01) {
        archiveGroup(group.name, userId);
      }
    });

    // Filter out groups that are effectively paid (0 or negative) so they don't clutter the list
    // while the async archive happens in the background.
    const activeGroups = groupsArray.filter((g) => g.total > 0.01);

    setGroupedDebts(activeGroups);
    setGrandTotal(total);
  }

  // Helper to move a whole person to history if they reach 0
  async function archiveGroup(name: string, userId: string) {
    await supabase
      .from("debts")
      .update({ is_paid: true })
      .eq("user_id", userId)
      .eq("borrower_name", name);
    // We don't need to refetch immediately, it will clear on next load
  }

  const toggleExpand = (index: number) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const newDebts = [...groupedDebts];
    newDebts[index].isExpanded = !newDebts[index].isExpanded;
    setGroupedDebts(newDebts);
  };

  // FIX 3: Smart Payoff
  // When clicking the circle, we don't just close the item.
  // We pay off the *remaining balance* of the person.
  const handleMarkPaid = async (
    personName: string,
    currentTotalOwed: number
  ) => {
    if (currentTotalOwed <= 0) return;

    Alert.alert(
      "Clear Debt?",
      `This will record a final payment of $${currentTotalOwed.toFixed(
        2
      )} and mark ${personName}'s account as fully paid.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm",
          onPress: async () => {
            try {
              const {
                data: { user },
              } = await supabase.auth.getUser();
              if (!user) return;

              // 1. Insert the "Closing Payment" to make math perfect
              // (Negative amount equal to what they currently owe)
              await supabase.from("debts").insert({
                user_id: user.id,
                borrower_name: personName,
                amount: -currentTotalOwed,
                description: "Final Payoff / Cleared",
                is_paid: true, // Insert as paid immediately so it goes to history
              });

              // 2. Mark all other items for this person as paid
              const { error } = await supabase
                .from("debts")
                .update({ is_paid: true })
                .eq("user_id", user.id)
                .eq("borrower_name", personName);

              if (error) throw error;

              // 3. Refresh
              fetchData();
            } catch (error) {
              Alert.alert("Error", "Could not update debt.");
            }
          },
        },
      ]
    );
  };

  const renderGroup = ({
    item,
    index,
  }: {
    item: GroupedDebt;
    index: number;
  }) => (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.cardHeader}
        onPress={() => toggleExpand(index)}
        activeOpacity={0.7}
      >
        <View style={styles.headerLeft}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {item.name.charAt(0).toUpperCase()}
            </Text>
          </View>
          <View>
            <Text style={styles.personName}>{item.name}</Text>
            <Text style={styles.itemCount}>
              {item.items.filter((d) => d.amount > 0).length} items pending
            </Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          <Text style={styles.personTotal}>${item.total.toFixed(2)}</Text>

          {item.isExpanded ? (
            <TouchableOpacity
              style={styles.payButton}
              onPress={() =>
                router.push({
                  pathname: "/pay-debt" as any,
                  params: {
                    name: item.name,
                    currentDebt: item.total.toString(),
                  },
                })
              }
            >
              <Text style={styles.payButtonText}>PARTIAL PAY</Text>
            </TouchableOpacity>
          ) : (
            <Ionicons name="chevron-down" size={20} color="#999" />
          )}
        </View>
      </TouchableOpacity>

      {item.isExpanded && (
        <View style={styles.itemsList}>
          {item.items
            .filter((debt) => debt.amount > 0)
            .map((debt) => (
              <View key={debt.id} style={styles.debtItem}>
                {/* FIX 4: The checkmark now clears the WHOLE person, not just one row */}
                <TouchableOpacity
                  onPress={() => handleMarkPaid(item.name, item.total)}
                >
                  <Ionicons name="ellipse-outline" size={24} color="#ccc" />
                </TouchableOpacity>

                <View style={styles.debtDetails}>
                  <Text style={styles.debtReason}>
                    {debt.description || "No description"}
                  </Text>
                  <Text style={styles.debtDate}>
                    {new Date(debt.due_date).toLocaleDateString()}
                  </Text>
                </View>

                <Text style={styles.debtAmount}>
                  ${Math.abs(debt.amount).toFixed(2)}
                </Text>
              </View>
            ))}
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topBar}>
        <View>
          <Text style={styles.greeting}>Welcome back,</Text>
          <Text style={styles.username}>{username}</Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <TouchableOpacity
            style={styles.historyButton}
            onPress={() => router.push("/history" as any)}
          >
            <Ionicons name="time-outline" size={24} color="#088F8F" />
          </TouchableOpacity>

          <View style={styles.totalBadge}>
            <Text style={styles.totalLabel}>TOTAL OWED</Text>
            <Text style={styles.totalValue}>${grandTotal.toFixed(2)}</Text>
          </View>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator
          size="large"
          color="#088F8F"
          style={{ marginTop: 50 }}
        />
      ) : groupedDebts.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="wallet-outline" size={64} color="#ddd" />
          <Text style={styles.emptyText}>You are debt free!</Text>
          <Text style={styles.emptySubText}>Tap + to add a new IOU.</Text>
        </View>
      ) : (
        <FlatList
          data={groupedDebts}
          keyExtractor={(item) => item.name}
          renderItem={renderGroup}
          contentContainerStyle={{ paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
        />
      )}

      <TouchableOpacity
        style={styles.fab}
        onPress={() => router.push("/add-debt")}
      >
        <Ionicons name="add" size={32} color="#fff" />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f7fa",
    padding: 20,
    paddingBottom: 0,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  greeting: { fontSize: 14, color: "#666" },
  username: { fontSize: 22, fontWeight: "bold", color: "#333" },
  historyButton: {
    backgroundColor: "#fff",
    padding: 10,
    borderRadius: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    elevation: 2,
  },
  totalBadge: {
    backgroundColor: "#088F8F",
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderRadius: 12,
    alignItems: "flex-end",
    elevation: 5,
    shadowColor: "#088F8F",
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
    backgroundColor: "#fff",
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
  headerLeft: { flexDirection: "row", alignItems: "center" },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#e0f2f1",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  avatarText: { color: "#088F8F", fontWeight: "bold", fontSize: 18 },
  personName: { fontSize: 16, fontWeight: "600", color: "#333" },
  itemCount: { fontSize: 12, color: "#999" },
  headerRight: { alignItems: "flex-end" },
  personTotal: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#333",
    marginBottom: 4,
  },
  itemsList: {
    backgroundColor: "#fafafa",
    borderTopWidth: 1,
    borderTopColor: "#f0f0f0",
  },
  debtItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
  },
  debtDetails: { flex: 1, marginLeft: 15 },
  debtReason: { fontSize: 14, color: "#333", fontWeight: "500" },
  debtDate: { fontSize: 12, color: "#999", marginTop: 2 },
  debtAmount: { fontSize: 14, fontWeight: "bold", color: "#333" },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    opacity: 0.8,
  },
  emptyText: { fontSize: 18, fontWeight: "600", color: "#333", marginTop: 20 },
  emptySubText: { fontSize: 14, color: "#999", marginTop: 8 },
  fab: {
    position: "absolute",
    bottom: 30,
    right: 20,
    backgroundColor: "#088F8F",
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
  payButton: {
    backgroundColor: "#e6fffa",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#088F8F",
    marginTop: 4,
  },
  payButtonText: {
    color: "#088F8F",
    fontWeight: "bold",
    fontSize: 10,
  },
});
