import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS } from "@/constants/colors";
import { useData } from "@/lib/data";
import { formatDate } from "@/lib/dates";
import { showAlert } from "@/lib/dialogs";
import { formatJOD, parseAmount } from "@/lib/money";
import { toTitleCase } from "@/lib/names";

export default function PayDebtScreen() {
  const router = useRouter();
  const { debtId } = useLocalSearchParams<{ debtId?: string }>();
  const { debts, initialLoading, recordPayment } = useData();
  const [amount, setAmount] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const debt = debts.find((d) => d.id === debtId && !d.is_paid && d.amount > 0);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  if (!debt && (initialLoading || submitted)) {
    // Still loading, or the loan was just paid in full and the screen is
    // closing — don't flash the "no longer exists" message.
    return <View style={styles.safeArea} />;
  }

  if (!debt) {
    return (
      <SafeAreaView style={[styles.container, styles.centered]}>
        <Ionicons name="checkmark-done-circle-outline" size={64} color="#ccc" />
        <Text style={styles.missingText}>This loan is already paid off or no longer exists.</Text>
        <TouchableOpacity style={styles.saveButton} onPress={close}>
          <Text style={styles.saveButtonText}>Go back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const borrowerName = toTitleCase(debt.borrower_name);

  function handleSave() {
    if (!debt) return;
    const payment = parseAmount(amount);
    if (payment === null) {
      showAlert("Invalid amount", "Please enter an amount greater than 0.");
      return;
    }
    if (payment > debt.amount) {
      showAlert(
        "Overpayment",
        `This loan is only ${formatJOD(debt.amount)}. You can't record a payment of ${formatJOD(payment)} towards it.`
      );
      return;
    }

    try {
      // Saved on the device straight away and uploaded when online.
      recordPayment(debt.id, payment);
      setSubmitted(true);
      close();
    } catch (error) {
      showAlert("Error", error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.title}>Record Payment</Text>
            <TouchableOpacity onPress={close} accessibilityLabel="Close">
              <Ionicons name="close" size={28} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle}>
            Paying off <Text style={{ fontWeight: "bold" }}>{borrowerName}&apos;s</Text> loan of{" "}
            <Text style={{ color: COLORS.primary, fontWeight: "bold" }}>
              {formatJOD(debt.amount)}
            </Text>
            {debt.description ? ` for "${debt.description}"` : ""} from{" "}
            {formatDate(debt.due_date)}.
          </Text>

          <View style={styles.amountContainer}>
            <Text style={styles.currencySymbol}>JOD</Text>
            <TextInput
              style={styles.amountInput}
              placeholder="0.00"
              placeholderTextColor="#86a98f"
              keyboardType="decimal-pad"
              inputMode="decimal"
              value={amount}
              onChangeText={setAmount}
              autoFocus
            />
          </View>

          <TouchableOpacity
            style={styles.fullAmountChip}
            onPress={() => setAmount(String(debt.amount))}
          >
            <Text style={styles.fullAmountText}>
              Full amount ({formatJOD(debt.amount)})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
            <Text style={styles.saveButtonText}>Confirm Payment</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  container: { flex: 1, backgroundColor: "#fff", padding: 20 },
  centered: { justifyContent: "center", alignItems: "center", gap: 12 },
  missingText: { fontSize: 16, color: COLORS.textMuted, textAlign: "center" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 10,
    marginBottom: 30,
  },
  title: { fontSize: 24, fontWeight: "bold", color: COLORS.text },
  subtitle: { fontSize: 16, color: COLORS.textMuted, marginBottom: 20, lineHeight: 22 },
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
    color: COLORS.successText,
    marginRight: 10,
  },
  amountInput: {
    flex: 1,
    paddingVertical: 15,
    fontSize: 20,
    fontWeight: "bold",
    color: COLORS.successText,
  },
  fullAmountChip: {
    alignSelf: "flex-start",
    marginTop: 12,
    backgroundColor: COLORS.successSoft,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  fullAmountText: { color: COLORS.successText, fontWeight: "600", fontSize: 13 },
  saveButton: {
    backgroundColor: COLORS.success,
    padding: 18,
    paddingHorizontal: 30,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 30,
  },
  saveButtonText: { color: "#fff", fontSize: 18, fontWeight: "bold" },
});
