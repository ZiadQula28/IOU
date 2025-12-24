import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../lib/supabase";

export default function PayDebtScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();

  const debtId = params.debtId as string;
  const currentAmount = parseFloat((params.currentAmount as string) || "0");
  const borrowerName = params.name as string;

  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSave() {
    if (!amount) {
      Alert.alert("Error", "Please enter an amount");
      return;
    }

    const payValue = parseFloat(amount);

    // 1. Validation
    if (payValue > currentAmount) {
      Alert.alert(
        "Overpayment Warning",
        `This specific loan is only $${currentAmount.toFixed(
          2
        )}. You cannot pay $${payValue.toFixed(2)} towards it.`
      );
      return;
    }

    setLoading(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("No user found");

      const newAmount = currentAmount - payValue;
      const isFullyPaid = newAmount <= 0.01;

      // 2. UPDATE existing debt (Lower the balance)
      // If it reaches 0, we mark the original debt as paid too.
      const { error: updateError } = await supabase
        .from("debts")
        .update({
          amount: newAmount,
          is_paid: isFullyPaid,
        })
        .eq("id", debtId);

      if (updateError) throw updateError;

      // 3. NEW: INSERT A RECEIPT (For History)
      // We save a negative record so the History screen sees the payment transaction.
      const { error: receiptError } = await supabase.from("debts").insert({
        user_id: user.id,
        borrower_name: borrowerName,
        amount: -payValue, // Negative to show as Green Payment
        description: `Partial Payment`,
        is_paid: true, // Immediately send to History
        due_date: new Date().toISOString(),
      });

      if (receiptError) throw receiptError;

      setLoading(false);
      router.back();
    } catch (error) {
      setLoading(false);
      if (error instanceof Error) Alert.alert("Error", error.message);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1 }}
    >
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Record Payment</Text>
          <TouchableOpacity onPress={() => router.back()}>
            <Ionicons name="close" size={28} color="#333" />
          </TouchableOpacity>
        </View>

        <Text style={styles.subtitle}>
          Paying off{" "}
          <Text style={{ fontWeight: "bold" }}>{borrowerName}'s</Text> loan of{" "}
          <Text style={{ color: "#088F8F", fontWeight: "bold" }}>
            JOD{currentAmount.toFixed(2)}
          </Text>
          .
        </Text>

        <View style={styles.amountContainer}>
          <Text style={styles.currencySymbol}>JOD</Text>
          <TextInput
            style={styles.amountInput}
            placeholder="0.00"
            keyboardType="numeric"
            value={amount}
            onChangeText={setAmount}
            autoFocus
          />
        </View>

        <TouchableOpacity
          style={styles.saveButton}
          onPress={handleSave}
          disabled={loading}
        >
          <Text style={styles.saveButtonText}>
            {loading ? "Saving..." : "Confirm Payment"}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff", padding: 20 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 10,
    marginBottom: 30,
  },
  title: { fontSize: 24, fontWeight: "bold" },
  subtitle: { fontSize: 16, color: "#666", marginBottom: 20 },
  amountContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f0fdf4",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#86efac",
    paddingHorizontal: 15,
  },
  currencySymbol: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#166534",
    marginRight: 10,
  },
  amountInput: {
    flex: 1,
    paddingVertical: 15,
    fontSize: 20,
    fontWeight: "bold",
    color: "#166534",
  },
  saveButton: {
    backgroundColor: "#16a34a",
    padding: 18,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 30,
  },
  saveButtonText: { color: "#fff", fontSize: 18, fontWeight: "bold" },
});
