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
import { formatJOD, parseAmount, roundMoney } from "@/lib/money";
import { nameKey, toTitleCase } from "@/lib/names";
import { oldestFirst, splitPayment } from "@/lib/payments";

/** One payment from a person, spread over their loans (see lib/payments.ts). */
export default function ReceivePaymentScreen() {
  const router = useRouter();
  const { person } = useLocalSearchParams<{ person?: string }>();
  const { debts, initialLoading, recordLumpPayment } = useData();
  const [amount, setAmount] = useState("");
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);

  const loans = oldestFirst(
    debts.filter((d) => !d.is_paid && d.amount > 0 && nameKey(d.borrower_name) === person)
  );
  const total = loans.reduce((sum, loan) => roundMoney(sum + loan.amount), 0);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  if (submitted || (loans.length === 0 && initialLoading)) {
    // Still loading, or saved and closing — don't flash the updated loans.
    return <View style={styles.safeArea} />;
  }

  if (loans.length === 0) {
    return (
      <SafeAreaView style={[styles.container, styles.centered]}>
        <Ionicons name="checkmark-done-circle-outline" size={64} color="#ccc" />
        <Text style={styles.missingText}>This person has no open loans.</Text>
        <TouchableOpacity style={styles.saveButton} onPress={close}>
          <Text style={styles.saveButtonText}>Go back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const personName = toTitleCase(loans[0].borrower_name);
  const payment = parseAmount(amount);
  const tooMuch = payment !== null && payment > total;
  const splits =
    payment !== null && !tooMuch ? splitPayment(loans, payment, pickedIds) : [];

  const togglePicked = (id: string) =>
    setPickedIds((prev) =>
      prev.includes(id) ? prev.filter((other) => other !== id) : [...prev, id]
    );

  function handleSave() {
    if (submitted) return;
    if (payment === null) {
      showAlert("Invalid amount", "Please enter an amount greater than 0.");
      return;
    }
    if (tooMuch) {
      showAlert(
        "Overpayment",
        `${personName} only owes you ${formatJOD(total)}. You can't record a payment of ${formatJOD(payment)}.`
      );
      return;
    }

    try {
      // Saved on the device straight away and uploaded when online.
      recordLumpPayment(splits);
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
        <ScrollView
          style={styles.container}
          contentContainerStyle={{ paddingBottom: 60 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <Text style={styles.title}>Receive Payment</Text>
            <TouchableOpacity onPress={close} accessibilityLabel="Close">
              <Ionicons name="close" size={28} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          <Text style={styles.subtitle}>
            How much did <Text style={{ fontWeight: "bold" }}>{personName}</Text> pay you?
            They owe{" "}
            <Text style={{ color: COLORS.primary, fontWeight: "bold" }}>
              {formatJOD(total)}
            </Text>
            .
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
              onSubmitEditing={handleSave}
              autoFocus
            />
          </View>

          <Text style={[styles.summary, tooMuch && { color: COLORS.danger }]}>
            {tooMuch
              ? `That's more than the ${formatJOD(total)} they owe.`
              : payment === null
                ? "Enter an amount to see which loans it pays."
                : `${formatJOD(roundMoney(total - payment))} will still be owed.`}
          </Text>

          <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
            <Text style={styles.saveButtonText}>Confirm Payment</Text>
          </TouchableOpacity>

          <Text style={styles.listHint}>
            Oldest loans are paid first, unless one matches the amount exactly. Tap
            loans to pay those first instead.
          </Text>

          {loans.map((loan) => {
            const paid = splits.find((s) => s.debtId === loan.id)?.paid ?? 0;
            const left = roundMoney(loan.amount - paid);
            const picked = pickedIds.includes(loan.id);
            return (
              <TouchableOpacity
                key={loan.id}
                style={[styles.loan, paid > 0 && styles.loanPaid]}
                activeOpacity={0.6}
                onPress={() => togglePicked(loan.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: picked }}
                accessibilityLabel={`Pay ${loan.description || "loan"} of ${formatJOD(loan.amount)} first`}
              >
                <Ionicons
                  name={picked ? "checkbox" : "square-outline"}
                  size={22}
                  color={picked ? COLORS.primary : "#ccc"}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.loanReason}>
                    {loan.description || "No description"}
                  </Text>
                  <Text style={styles.loanDate}>{formatDate(loan.due_date)}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.loanAmount}>{formatJOD(loan.amount)}</Text>
                  {paid > 0 && (
                    <Text style={styles.loanResult}>
                      {left > 0
                        ? `−${formatJOD(paid)} · ${formatJOD(left)} left`
                        : "Paid in full"}
                    </Text>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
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
    marginBottom: 20,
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
  summary: { marginTop: 10, fontSize: 14, color: COLORS.textMuted },
  saveButton: {
    backgroundColor: COLORS.success,
    padding: 18,
    paddingHorizontal: 30,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 16,
  },
  saveButtonText: { color: "#fff", fontSize: 18, fontWeight: "bold" },
  listHint: {
    marginTop: 24,
    marginBottom: 10,
    fontSize: 13,
    color: COLORS.textMuted,
    lineHeight: 18,
  },
  loan: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  loanPaid: { backgroundColor: "#f0fdf4", borderColor: "#86efac" },
  loanReason: { fontSize: 14, fontWeight: "500", color: COLORS.text },
  loanDate: { fontSize: 12, color: COLORS.textFaint, marginTop: 2 },
  loanAmount: { fontSize: 14, fontWeight: "bold", color: COLORS.text },
  loanResult: { fontSize: 12, fontWeight: "600", color: COLORS.successText, marginTop: 2 },
});
