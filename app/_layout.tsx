import { DragDropProvider } from "@/components/dnd/DragDropProvider";
import { useAppUpdateStore } from "@/store/appUpdateStore";
import { useSessionStore } from "@/store/sessionStore";
import { lightTheme } from "@/theme";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import React, { useEffect } from "react";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { PaperProvider, ThemeProvider } from "react-native-paper";
import { SafeAreaProvider } from "react-native-safe-area-context";
import "react-native-url-polyfill/auto";
import "../global.css";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  // Resumes a previously-active host/guest session sync connection after an app restart.
  useEffect(() => {
    useSessionStore.getState().rehydrateConnection();
  }, []);

  // Quietly checks for a newer release so Settings → Update Version can flag
  // it. A failed check (offline) is ignored; tapping the tile retries.
  // Skipped on web: the app ships only as an APK, and every web e2e test
  // launch would otherwise spend the shared GitHub API allowance (on web the
  // check falls back to the rate-limited API).
  useEffect(() => {
    if (Platform.OS === "web") return;
    useAppUpdateStore
      .getState()
      .checkForUpdate()
      .catch(() => {});
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        {/* Bottom sheets mount at BottomSheetModalProvider's host, outside
            PaperProvider, so they'd fall back to Paper's default (purple)
            theme. ThemeProvider supplies just the theme up here; PaperProvider
            stays inside so its Portal host keeps the existing sheet/dialog
            stacking order. */}
        <ThemeProvider theme={lightTheme}>
          <BottomSheetModalProvider>
            <PaperProvider theme={lightTheme}>
              {/* Player drag-and-drop layer (Stack/Court screens); its floating
                  chip draws above every screen. */}
              <DragDropProvider>
                <Stack screenOptions={{ headerShown: false }}>
                  <Stack.Screen name="(tabs)" />
                </Stack>
              </DragDropProvider>
            </PaperProvider>
          </BottomSheetModalProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
