import React from "react";
import {
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function SignUpScreen() {
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [username, setUsername] = React.useState("");

  const handleSignUp = () => {
    console.log("Sign up:", { username, email });
    Alert.alert("Sign up attempt", `Creating account for ${username}`);
  };

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.header}>Sign Up Screen</Text>

      <Text style={styles.label}>Username</Text>
      <TextInput
        style={styles.input}
        onChangeText={setUsername}
        placeholder="Username"
        value={username}
      />

      <Text style={styles.label}>Email</Text>
      <TextInput
        style={styles.input}
        onChangeText={setEmail}
        placeholder="Email"
        value={email}
      />

      <Text style={styles.label}>Password</Text>
      <TextInput
        style={styles.input}
        onChangeText={setPassword}
        placeholder="Password"
        value={password}
        secureTextEntry={true}
      />

      <TouchableOpacity style={styles.buttonContainer} onPress={handleSignUp}>
        <Text style={styles.buttonText}>Sign Up</Text>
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
    marginBottom: 20,
    textAlign: "center",
  },
  label: {
    fontSize: 16,
    marginBottom: 5,
    marginTop: 10,
    fontWeight: "600",
  },
  input: {
    height: 50,
    borderColor: "#ccc",
    borderWidth: 1,
    borderRadius: 8, // Makes the corners round
    paddingLeft: 10,
    backgroundColor: "#f9f9f9",
    marginBottom: 15,
  },
  buttonContainer: {
    borderRadius: 8,
    backgroundColor: "#088F8F",
    marginTop: 30,
    paddingVertical: 10,
    alignItems: "center",
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
});

// The Text component is used to display text on the screen.
// The SafeAreaView component is used to create a safe area for the screen.
// The TextInput component is used to create a text input field for the user to enter text.
// The Button component is used to create a button for the user to press.
// The Alert.alert() method is used to display a simple alert message when the button is pressed.
