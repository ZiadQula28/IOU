import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS } from "@/constants/colors";
import { showAlert } from "@/lib/dialogs";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleLogin = async () => {
    // 1. Basic Validation
    if (!email.trim() || !password) {
      showAlert("Error", "Please fill in all fields");
      return;
    }

    setLoading(true);

    // 2. The Check: Send credentials to Supabase
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: password,
    });

    setLoading(false);

    // 3. Handle the Result. On success there's nothing to do here: the app
    // notices the new session and opens the Debts screen by itself.
    if (error) {
      showAlert("Error", error.message);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.header}>Log in to IOU</Text>

      {!isSupabaseConfigured && (
        <View style={styles.configWarning}>
          <Text style={styles.configWarningText}>
            This build is missing its Supabase settings (EXPO_PUBLIC_SUPABASE_URL /
            EXPO_PUBLIC_SUPABASE_ANON_KEY), so logging in won&apos;t work. Add them to
            the build variables and build again.
          </Text>
        </View>
      )}

      <Text style={styles.label}>Email</Text>
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        placeholder="Email"
        placeholderTextColor={COLORS.textFaint}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
      />

      <Text style={styles.label}>Password</Text>
      <TextInput
        style={styles.input}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        placeholder="Password"
        placeholderTextColor={COLORS.textFaint}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={handleLogin}
      />

      <TouchableOpacity
        style={styles.buttonContainer}
        onPress={handleLogin}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Log in</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity onPress={() => router.push("/auth/sign-up")}>
        <Text style={styles.link}>Don&apos;t have an account? Sign Up!</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: "#fff",
  },
  header: {
    fontSize: 24,
    fontWeight: "bold",
    marginTop: 40,
    marginBottom: 20,
    textAlign: "center",
    color: COLORS.text,
  },
  configWarning: {
    backgroundColor: COLORS.dangerSoft,
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
  },
  configWarningText: { color: COLORS.danger, fontSize: 13 },
  label: {
    fontSize: 16,
    marginBottom: 5,
    marginTop: 10,
    fontWeight: "600",
    color: COLORS.text,
  },
  input: {
    height: 50,
    borderColor: "#ccc",
    borderWidth: 1,
    borderRadius: 8,
    paddingLeft: 10,
    backgroundColor: "#f9f9f9",
    marginBottom: 10,
    fontSize: 16,
    color: COLORS.text,
  },
  buttonContainer: {
    borderRadius: 8,
    backgroundColor: COLORS.primary,
    marginTop: 30,
    paddingVertical: 15,
    alignItems: "center",
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  link: { color: COLORS.primary, textAlign: "center", marginTop: 16, fontWeight: "600" },
});

// The useState hook is used to create state variables in functional components. It takes two arguments: the initial value of the state and a function that updates the state when called.

// In this code, we create two state variables: email and password. We also define a handleLogin function that will be called when the user clicks the login button.
