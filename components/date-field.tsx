import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useState } from "react";
import { Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS } from "@/constants/colors";
import { formatDate } from "@/lib/dates";

/**
 * Date picker for iOS/Android. The web version is in date-field.web.tsx,
 * because the native picker library renders nothing in a browser.
 */
export function DateField({
  value,
  onChange,
}: {
  value: Date;
  onChange: (date: Date) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <View>
      <TouchableOpacity style={styles.button} onPress={() => setOpen(!open)}>
        <Ionicons name="calendar-outline" size={20} color={COLORS.textMuted} />
        <Text style={styles.text}>{formatDate(value)}</Text>
      </TouchableOpacity>

      {open && (
        <DateTimePicker
          value={value}
          mode="date"
          display="default"
          onChange={(event, selected) => {
            if (Platform.OS === "android") setOpen(false);
            if (selected && event.type !== "dismissed") onChange(selected);
          }}
        />
      )}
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
  text: { marginLeft: 10, fontSize: 16, color: COLORS.text },
});
