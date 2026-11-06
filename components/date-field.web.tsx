import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { COLORS } from "@/constants/colors";
import { toInputDate } from "@/lib/dates";

/**
 * Web version of the date picker: the browser's own date input, which opens
 * the phone's native calendar on iOS/Android browsers.
 */
export function DateField({
  value,
  onChange,
}: {
  value: Date;
  onChange: (date: Date) => void;
}) {
  return (
    <View style={styles.button}>
      <Ionicons name="calendar-outline" size={20} color={COLORS.textMuted} />
      <input
        type="date"
        aria-label="Date lent"
        value={toInputDate(value)}
        onChange={(event) => {
          const [year, month, day] = event.target.value.split("-").map(Number);
          if (year && month && day) onChange(new Date(year, month - 1, day));
        }}
        style={{
          flex: 1,
          marginLeft: 10,
          border: "none",
          outline: "none",
          background: "transparent",
          // 16px stops iOS Safari from zooming in when the field is tapped.
          fontSize: 16,
          // Same font as the rest of the app (react-native-web's default).
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
          color: COLORS.text,
          minHeight: 22,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f9f9f9",
    padding: 15,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
});
