import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo, useState } from "react";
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
import { DateField } from "@/components/date-field";
import { COLORS } from "@/constants/colors";
import { useData } from "@/lib/data";
import { toStoredDate } from "@/lib/dates";
import { showAlert } from "@/lib/dialogs";
import { formatJOD, parseAmount } from "@/lib/money";
import { nameKey, toTitleCase } from "@/lib/names";

export default function AddDebtScreen() {
  const router = useRouter();
  const { debts, addDebt } = useData();
  // A name is passed in when you tap a person on the home screen.
  const params = useLocalSearchParams<{ prefilledName?: string }>();
  const prefilledName = params.prefilledName ?? "";

  const [name, setName] = useState(prefilledName);
  const [nameFocused, setNameFocused] = useState(false);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(new Date());

  const parsedAmount = parseAmount(amount);

  // People you've lent to before, so the same person isn't saved under two
  // spellings ("Ahmad" vs "Ahmed ").
  const suggestions = useMemo(() => {
    const typed = nameKey(name);
    if (!typed) return [];
    const seen = new Map<string, string>();
    for (const debt of debts) {
      const key = nameKey(debt.borrower_name);
      if (key !== typed && key.includes(typed) && !seen.has(key)) {
        seen.set(key, toTitleCase(debt.borrower_name));
      }
    }
    return [...seen.values()].slice(0, 4);
  }, [debts, name]);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  function handleSave() {
    const cleanName = toTitleCase(name);
    if (!cleanName) {
      showAlert("Missing name", "Please enter who owes you.");
      return;
    }
    if (parsedAmount === null) {
      showAlert("Invalid amount", "Please enter an amount greater than 0, e.g. 50 or 12.5");
      return;
    }

    // Saved on the device straight away and uploaded when online.
    addDebt({
      borrower_name: cleanName,
      amount: parsedAmount,
      description: note.trim(),
      due_date: toStoredDate(date),
    });
    close();
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.headerTitle}>New IOU</Text>
            <TouchableOpacity onPress={close} accessibilityLabel="Close">
              <Ionicons name="close" size={28} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          {/* Name */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Who owes you?</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. John Doe"
              placeholderTextColor={COLORS.textFaint}
              value={name}
              onChangeText={setName}
              onFocus={() => setNameFocused(true)}
              onBlur={() => setTimeout(() => setNameFocused(false), 150)}
              autoCapitalize="words"
              autoComplete="off"
              autoCorrect={false}
              // Only focus the name if it wasn't filled in for us.
              autoFocus={!prefilledName}
            />
            {nameFocused && suggestions.length > 0 && (
              <View style={styles.suggestions}>
                {suggestions.map((suggestion) => (
                  <TouchableOpacity
                    key={suggestion}
                    style={styles.suggestionChip}
                    onPress={() => setName(suggestion)}
                  >
                    <Ionicons name="person-outline" size={14} color={COLORS.primary} />
                    <Text style={styles.suggestionText}>{suggestion}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

          {/* Amount */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>How much?</Text>
            <View style={styles.amountWrapper}>
              <Text style={styles.currency}>JOD</Text>
              <TextInput
                style={styles.amountInput}
                placeholder="0.00"
                placeholderTextColor={COLORS.textFaint}
                keyboardType="decimal-pad"
                inputMode="decimal"
                value={amount}
                onChangeText={setAmount}
                // Focus the amount if the name was filled in for us.
                autoFocus={!!prefilledName}
              />
            </View>
            {amount.trim() !== "" && (
              <Text style={[styles.hint, parsedAmount === null && styles.hintError]}>
                {parsedAmount === null
                  ? "Enter a number greater than 0"
                  : `Will be saved as ${formatJOD(parsedAmount)}`}
              </Text>
            )}
          </View>

          {/* Date */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Date Lent</Text>
            <DateField value={date} onChange={setDate} />
          </View>

          {/* Note */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Note (Optional)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="What was this for? (e.g. Dinner, Rent)"
              placeholderTextColor={COLORS.textFaint}
              value={note}
              onChangeText={setNote}
              multiline
              numberOfLines={3}
            />
          </View>

          <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
            <Text style={styles.saveButtonText}>Save Debt</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  container: { flex: 1, backgroundColor: "#fff", padding: 20 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 10,
    marginBottom: 30,
  },
  headerTitle: { fontSize: 24, fontWeight: "bold", color: COLORS.text },
  inputGroup: { marginBottom: 20 },
  label: { fontSize: 16, fontWeight: "600", marginBottom: 8, color: COLORS.text },
  input: {
    backgroundColor: "#f9f9f9",
    padding: 15,
    borderRadius: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.text,
  },
  suggestions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  suggestionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.primarySoft,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  suggestionText: { color: COLORS.primary, fontWeight: "600", fontSize: 14 },
  amountWrapper: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f9f9f9",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 15,
  },
  currency: {
    fontSize: 16,
    fontWeight: "bold",
    color: COLORS.text,
    marginRight: 10,
  },
  amountInput: { flex: 1, paddingVertical: 15, fontSize: 16, color: COLORS.text },
  hint: { marginTop: 6, fontSize: 13, color: COLORS.textMuted },
  hintError: { color: COLORS.danger },
  textArea: { height: 100, textAlignVertical: "top" },
  saveButton: {
    backgroundColor: COLORS.primary,
    padding: 18,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 10,
    marginBottom: 40,
  },
  saveButtonText: { color: "#fff", fontSize: 18, fontWeight: "bold" },
});
