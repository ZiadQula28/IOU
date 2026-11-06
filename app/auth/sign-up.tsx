import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS } from "@/constants/colors";
import { showAlert } from "@/lib/dialogs";
import { supabase } from "@/lib/supabase";

export default function SignUpScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const goToLogin = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/auth/login");
  };

  const handleSignUp = async () => {
    // 1. Validation
    if (!email.trim() || !password || !username.trim()) {
      showAlert("Error", "Please fill in all fields");
      return;
    }
    if (password !== confirmPassword) {
      showAlert("Error", "Passwords do not match");
      return;
    }

    setLoading(true);

    // 2. Create User
    const { data, error: authError } = await supabase.auth.signUp({
      email: email.trim(),
      password: password,
    });

    if (authError) {
      showAlert("Error", authError.message);
      setLoading(false);
      return;
    }
    if (!data.user) {
      setLoading(false);
      return;
    }

    // 3. Create Profile
    const { error: profileError } = await supabase.from("profiles").insert({
      id: data.user.id,
      full_name: username.trim(),
      email: email.trim(),
    });
    setLoading(false);

    if (data.session) {
      // Logged in straight away — the app opens the Debts screen by itself.
      if (profileError) {
        showAlert(
          "Account created",
          "We couldn't save your name (" + profileError.message + "). You can set it in Profile."
        );
      }
    } else {
      // Supabase is set to require email confirmation first.
      showAlert("Account created", "Check your email to confirm your account, then log in.");
      goToLogin();
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={goToLogin} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="black" />
        </TouchableOpacity>

        <Text style={styles.header}>Sign Up</Text>

        <Text style={styles.label}>Username</Text>
        <TextInput
          style={styles.input}
          onChangeText={setUsername}
          placeholder="Choose a username"
          placeholderTextColor={COLORS.textFaint}
          value={username}
          autoComplete="name"
        />

        <Text style={styles.label}>Email</Text>
        <TextInput
          style={styles.input}
          onChangeText={setEmail}
          placeholder="Enter email"
          placeholderTextColor={COLORS.textFaint}
          value={email}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          onChangeText={setPassword}
          placeholder="Enter password"
          placeholderTextColor={COLORS.textFaint}
          value={password}
          secureTextEntry={true}
          autoComplete="new-password"
          textContentType="newPassword"
        />

        <Text style={styles.label}>Confirm Password</Text>
        <TextInput
          style={styles.input}
          onChangeText={setConfirmPassword}
          placeholder="Re-enter password"
          placeholderTextColor={COLORS.textFaint}
          value={confirmPassword}
          secureTextEntry={true}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={handleSignUp}
        />

        <TouchableOpacity
          style={styles.buttonContainer}
          onPress={handleSignUp}
          disabled={loading} // Prevent double clicking
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Sign Up</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={goToLogin}>
          <Text style={styles.link}>Already have an account? Log in</Text>
        </TouchableOpacity>
      </ScrollView>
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
    marginBottom: 20,
    textAlign: "center",
    color: COLORS.text,
  },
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
  backButton: {
    marginBottom: 20,
  },
});

// The Text component is used to display text on the screen.
// The SafeAreaView component is used to create a safe area for the screen.
// The TextInput component is used to create a text input field for the user to enter text.
// The Button component is used to create a button for the user to press.
// The Alert.alert() method is used to display a simple alert message when the button is pressed.
