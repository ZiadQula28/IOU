import { useRouter } from "expo-router";
import { Text, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
export default function Screen() {
  const router = useRouter();
  return (
    <SafeAreaView>
      <Text>Work in progress</Text>

      <Text>Profile screen</Text>

      <TouchableOpacity onPress={() => router.push("/auth/sign-up")}>
        <Text style={{ color: "blue" }}>Go to Sign Up</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => router.push("/auth/login")}>
        <Text style={{ color: "blue" }}>Go to Login</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}
