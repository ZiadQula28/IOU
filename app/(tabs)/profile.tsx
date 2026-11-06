import { Ionicons } from "@expo/vector-icons";
import { decode } from "base64-arraybuffer";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { COLORS } from "@/constants/colors";
import { useAuth } from "@/lib/auth";
import { useData } from "@/lib/data";
import { confirmAsync, showAlert } from "@/lib/dialogs";
import { supabase } from "@/lib/supabase";

const OFFLINE_MESSAGE = "You're offline. Please try again when you're connected.";

function formatSyncTime(iso: string | null): string {
  if (!iso) return "never";
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const {
    profile,
    pendingCount,
    syncing,
    reachable,
    lastSyncedAt,
    refresh,
    updateProfileLocally,
  } = useData();

  const [editedName, setEditedName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Show the saved name until the user starts typing.
  const name = editedName ?? profile?.full_name ?? "";
  const email = profile?.email || user?.email || "";

  async function saveProfile() {
    if (!user) return;
    const fullName = name.trim();
    if (!fullName) {
      showAlert("Missing name", "Please enter your name.");
      return;
    }
    setSaving(true);
    const { error, status } = await supabase.from("profiles").upsert({
      id: user.id,
      full_name: fullName,
      email,
      updated_at: new Date().toISOString(),
    });
    setSaving(false);

    if (error) {
      showAlert("Couldn't save", status === 0 ? OFFLINE_MESSAGE : error.message);
      return;
    }
    updateProfileLocally({ full_name: fullName });
    setEditedName(null);
    showAlert("Saved", "Your profile was updated.");
  }

  async function uploadImage() {
    if (!user) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5,
        base64: true,
      });
      if (result.canceled || !result.assets?.length) return;

      setUploading(true);
      const image = result.assets[0];
      if (!image.base64) throw new Error("Could not read the image.");

      const contentType = image.mimeType ?? "image/jpeg";
      const extension = (contentType.split("/")[1] ?? "jpg").replace("jpeg", "jpg");
      const filePath = `${user.id}/${Date.now()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(filePath, decode(image.base64), { contentType });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from("profiles")
        .upsert({ id: user.id, avatar_url: urlData.publicUrl });
      if (updateError) throw updateError;

      updateProfileLocally({ avatar_url: urlData.publicUrl });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const offline = /fetch|network/i.test(message);
      showAlert("Couldn't upload photo", offline ? OFFLINE_MESSAGE : message);
    } finally {
      setUploading(false);
    }
  }

  async function handleSignOut() {
    if (pendingCount > 0) {
      const confirmed = await confirmAsync(
        "Unsynced changes",
        `${pendingCount} change${pendingCount === 1 ? " hasn't" : "s haven't"} been uploaded yet ` +
          "and will be lost if you log out now. Log out anyway?",
        "Log out",
        true
      );
      if (!confirmed) return;
    }
    setSigningOut(true);
    const error = await signOut();
    // On success the app switches to the login screen by itself.
    if (error) {
      setSigningOut(false);
      showAlert("Couldn't log out", error);
    }
  }

  const syncSummary = !reachable
    ? "Offline — changes are saved on this device"
    : pendingCount > 0
      ? `${pendingCount} change${pendingCount === 1 ? "" : "s"} waiting to sync`
      : "Everything is synced";

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={styles.headerContainer}>
          <Text style={styles.headerTitle}>Edit Profile</Text>
        </View>

        {/* Avatar */}
        <View style={styles.avatarContainer}>
          <TouchableOpacity onPress={uploadImage} disabled={uploading}>
            <View style={styles.avatarWrapper}>
              {profile?.avatar_url ? (
                <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarPlaceholder]}>
                  <Ionicons name="person" size={50} color={COLORS.textFaint} />
                </View>
              )}

              <View style={styles.editIconContainer}>
                {uploading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Ionicons name="camera" size={20} color="#fff" />
                )}
              </View>
            </View>
          </TouchableOpacity>
          <Text style={styles.changePhotoText}>Tap to change photo</Text>
        </View>

        {/* Form */}
        <View style={styles.form}>
          <Text style={styles.label}>Full Name</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setEditedName}
            placeholder="Enter your name"
            placeholderTextColor={COLORS.textFaint}
            autoComplete="name"
          />

          <Text style={styles.label}>Email Address</Text>
          <TextInput
            style={[styles.input, styles.disabledInput]}
            value={email}
            editable={false}
          />

          <TouchableOpacity style={styles.saveButton} onPress={saveProfile} disabled={saving}>
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.saveButtonText}>Save Changes</Text>
            )}
          </TouchableOpacity>

          {/* Sync status */}
          <View style={styles.syncCard}>
            <Ionicons
              name={!reachable ? "cloud-offline-outline" : pendingCount > 0 ? "sync" : "cloud-done-outline"}
              size={22}
              color={!reachable ? COLORS.warning : COLORS.primary}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.syncTitle}>{syncSummary}</Text>
              <Text style={styles.syncSubtitle}>Last updated: {formatSyncTime(lastSyncedAt)}</Text>
            </View>
            <TouchableOpacity
              onPress={() => refresh({ force: true })}
              disabled={syncing}
              hitSlop={10}
            >
              {syncing ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <Text style={styles.syncAction}>Sync now</Text>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.divider} />

          <TouchableOpacity
            style={styles.signOutButton}
            onPress={handleSignOut}
            disabled={signingOut}
          >
            {signingOut ? (
              <ActivityIndicator color="#ff4444" />
            ) : (
              <>
                <Ionicons
                  name="log-out-outline"
                  size={20}
                  color="#ff4444"
                  style={{ marginRight: 8 }}
                />
                <Text style={styles.signOutText}>Log Out</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  headerContainer: {
    padding: 20,
    paddingTop: 10,
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: COLORS.text,
  },
  avatarContainer: {
    alignItems: "center",
    marginBottom: 30,
  },
  avatarWrapper: {
    position: "relative",
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 3,
    borderColor: "#f0f0f0",
  },
  avatarPlaceholder: {
    backgroundColor: "#e1e1e1",
    justifyContent: "center",
    alignItems: "center",
  },
  editIconContainer: {
    position: "absolute",
    bottom: 5,
    right: 5,
    backgroundColor: COLORS.primary,
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#fff",
  },
  changePhotoText: {
    marginTop: 10,
    color: COLORS.textMuted,
    fontSize: 14,
  },
  form: {
    paddingHorizontal: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
    color: COLORS.textMuted,
    marginLeft: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
    borderRadius: 12,
    marginBottom: 20,
    fontSize: 16,
    backgroundColor: "#f8f8f8",
    color: COLORS.text,
  },
  disabledInput: {
    backgroundColor: "#f0f0f0",
    color: COLORS.textFaint,
  },
  saveButton: {
    backgroundColor: COLORS.primary,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 10,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  saveButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  syncCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 24,
    padding: 15,
    borderRadius: 12,
    backgroundColor: COLORS.background,
  },
  syncTitle: { fontSize: 14, fontWeight: "600", color: COLORS.text },
  syncSubtitle: { fontSize: 12, color: COLORS.textFaint, marginTop: 2 },
  syncAction: { fontSize: 14, fontWeight: "700", color: COLORS.primary },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 30,
  },
  signOutButton: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    padding: 15,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#ffdddd",
    backgroundColor: "#fff5f5",
  },
  signOutText: {
    color: "#ff4444",
    fontSize: 16,
    fontWeight: "600",
  },
});
