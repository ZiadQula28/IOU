import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../../lib/supabase";

export default function HomeScreen() {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchProfile();
  }, []);

  async function fetchProfile() {
    // 1. Get the current user
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      // 2. Fetch their profile using the User ID
      const { data, error } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", user.id)
        .single();

      if (data) {
        setName(data.full_name);
      }
    }
    setLoading(false);
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* HEADER SECTION */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hello,</Text>
          {loading ? (
            <ActivityIndicator size="small" color="#088F8F" />
          ) : (
            <Text style={styles.username}>{name || "User"}</Text>
          )}
        </View>
        {/* We can add an Avatar image here later */}
      </View>

      <View style={styles.content}>
        <Text style={styles.emptyText}>No debts found. You are debt free!</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    padding: 20,
  },
  header: {
    marginBottom: 30,
    // This pushes content to the top left
    alignItems: "flex-start",
  },
  greeting: {
    fontSize: 16,
    color: "#666",
  },
  username: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#000",
  },
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyText: {
    fontSize: 16,
    color: "#999",
  },
});
