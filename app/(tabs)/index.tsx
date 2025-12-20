import { useEffect, useState } from "react";
import { FlatList, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { supabase } from "../../lib/supabase"; // Access your database connection IOU/lib/supabase.ts

export default function App() {
  const [debts, setDebts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // This function fetches data from Supabase
  const fetchDebts = async () => {
    try {
      const { data, error } = await supabase
        .from("debts") // The table name we just created
        .select("*"); // Select all columns

      if (error) console.error("Error fetching debts:", error);
      else setDebts(data || []);
    } catch (err) {
      console.error("Unexpected error:", err);
    } finally {
      setLoading(false);
    }
  };

  // Run the fetch function when the app starts
  useEffect(() => {
    fetchDebts();
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>IOU Tracker</Text>
      </View>

      {/* The List of Debts */}
      <FlatList
        data={debts}
        keyExtractor={(item) => item.id.toString()}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View>
              <Text style={styles.person}>{item.person_name}</Text>
              <Text style={styles.description}>{item.description}</Text>
            </View>
            <Text style={styles.amount}>${item.amount}</Text>
          </View>
        )}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            No debts found. You are debt free!
          </Text>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f5f5f5",
  },
  header: {
    padding: 20,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
  },
  card: {
    backgroundColor: "#fff",
    padding: 15,
    marginHorizontal: 15,
    marginTop: 10,
    borderRadius: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  person: {
    fontSize: 18,
    fontWeight: "600",
  },
  description: {
    color: "#666",
    marginTop: 4,
  },
  amount: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#e74c3c", // Red color for debt
  },
  emptyText: {
    textAlign: "center",
    marginTop: 50,
    color: "#999",
    fontSize: 16,
  },
});
