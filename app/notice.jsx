import Header from "@/components/Header";
import OfflineBanner from "@/components/NoInternet";
import { NOTICES_URL } from "@/constants/links";
import { useTheme } from "@/hooks/useTheme";
import { fetchArsdNotices } from "@/services/ArsdScraper";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import * as Animatable from "react-native-animatable";
import { SafeAreaView } from "react-native-safe-area-context";
import { titleCase } from "title-case";

const TIMEOUT_MS = 10000;
const PAGE_SIZE = 10;

const NoticeCard = React.memo(({ item, theme, delay }) => {
  const cleanDate = item.date.replace(/\n/g, " ");
  return (
    <Animatable.View animation="zoomIn" duration={500} delay={delay} useNativeDriver>
      <TouchableOpacity
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.primary }]}
        onPress={() => Linking.openURL(item.url)}
        activeOpacity={0.7}
        accessibilityRole="link"
        accessibilityLabel={`Notice from ${cleanDate}: ${item.title}`}
        accessibilityHint="Double tap to view this notice in your browser"
      >
        <View style={styles.cardHeader} importantForAccessibility="no-hide-descendants">
          <View style={[styles.dateBadge, { backgroundColor: `${theme.primary}15` }]}>
            <Ionicons name="calendar-outline" size={12} color={theme.primary} style={{ marginRight: 4 }} />
            <Text style={[styles.dateText, { color: theme.primary }]}>{cleanDate}</Text>
          </View>
        </View>
        <View style={styles.cardBody} importantForAccessibility="no-hide-descendants">
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
            {titleCase(item.title.toLowerCase())}
          </Text>
          <View style={[styles.downloadIcon, { backgroundColor: theme.iconBg }]}>
            <Ionicons name="open-outline" size={18} color={theme.primary} />
          </View>
        </View>
      </TouchableOpacity>
    </Animatable.View>
  );
});
NoticeCard.displayName = "NoticeCard";

export default function Notices({ navigation }) {
  const { theme } = useTheme();
  const abortRef = useRef(null);

  const [allNotices, setAllNotices] = useState([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadNotices = useCallback(async ({ isRefresh = false } = {}) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    if (isRefresh) setIsRefreshing(true);

    try {
      const fresh = await fetchArsdNotices({ signal: controller.signal });
      if (fresh.length > 0) {
        setAllNotices(fresh);
        if (isRefresh) setVisibleCount(PAGE_SIZE);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        console.warn("Notice fetch failed:", err?.message || err);
      }
    } finally {
      clearTimeout(timer);
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem("SAVED_NOTICES")
      .then((cached) => {
        if (active && cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setAllNotices(parsed);
            setLoading(false);
          }
        }
      })
      .catch(() => {});

    loadNotices();
    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, [loadNotices]);

  const displayedNotices = allNotices.slice(0, visibleCount);
  const hasMore = visibleCount < allNotices.length;

  const handleLoadMore = useCallback(() => {
    if (hasMore && !loading) {
      setVisibleCount((prev) => prev + PAGE_SIZE);
    }
  }, [hasMore, loading]);

  const onRefresh = useCallback(() => {
    loadNotices({ isRefresh: true });
  }, [loadNotices]);

  const renderItem = useCallback(
    ({ index, item }) => <NoticeCard item={item} theme={theme} delay={(index % PAGE_SIZE) * 80} />,
    [theme]
  );

  const keyExtractor = useCallback((item, index) => item.id + index, []);

  const renderFooter = useCallback(() => {
    if (hasMore) {
      return (
        <View
          style={{ paddingVertical: 20, alignItems: "center" }}
          accessible
          accessibilityState={{ busy: true }}
          accessibilityLiveRegion="polite"
          accessibilityLabel="Loading older notices"
        >
          <ActivityIndicator size="small" color={theme.primary} importantForAccessibility="no" />
        </View>
      );
    }
    return (
      <TouchableOpacity
        onPress={() => Linking.openURL(NOTICES_URL)}
        accessibilityRole="link"
        accessibilityLabel="See more notices on the official website"
        hitSlop={10}
        style={{ alignItems: "center", justifyContent: "center", gap: 4, marginTop: 20 }}
      >
        <Text style={{ color: theme.footer, fontWeight: "bold", fontSize: 15 }} importantForAccessibility="no">
          ...see more on the website
        </Text>
      </TouchableOpacity>
    );
  }, [hasMore, theme]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <Header navigation={navigation} screenName="NOTICE BOARD" />

      {loading && allNotices.length === 0 ? (
        <View
          style={styles.centerContainer}
          accessible
          accessibilityState={{ busy: true }}
          accessibilityLiveRegion="polite"
          accessibilityLabel="Fetching latest notices"
        >
          <ActivityIndicator size="large" color={theme.primary} importantForAccessibility="no" />
          <Text style={[styles.loadingText, { color: theme.secondary }]} importantForAccessibility="no">
            Fetching latest notices...
          </Text>
        </View>
      ) : (
        <FlatList
          data={displayedNotices}
          keyExtractor={keyExtractor}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={11}
          removeClippedSubviews={Platform.OS === "android"}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.5}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={onRefresh}
              tintColor={theme.primary}
              colors={[theme.primary]}
            />
          }
          ListEmptyComponent={
            <View
              style={styles.centerContainer}
              accessible
              accessibilityRole="alert"
              accessibilityLabel="No recent notices found. Try checking the website."
            >
              <Ionicons name="document-text-outline" size={60} color={theme.primary} importantForAccessibility="no" />
              <Text style={[styles.emptyText, { color: theme.secondary }]} importantForAccessibility="no">
                No recent notices found. Try checking the website?
              </Text>
            </View>
          }
          ListFooterComponent={renderFooter}
          renderItem={renderItem}
        />
      )}
      <OfflineBanner />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 10 },
  listContainer: { padding: 10 },
  centerContainer: { flex: 1, justifyContent: "center", alignItems: "center", marginTop: 100 },
  loadingText: { marginTop: 12, fontSize: 14, fontWeight: "600" },
  emptyText: { marginTop: 16, fontSize: 15, fontWeight: "500" },
  card: {
    padding: 16,
    borderRadius: 16,
    marginBottom: 14,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  dateBadge: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingVertical: 3, borderRadius: 8 },
  dateText: { fontSize: 11, fontWeight: "800" },
  cardBody: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: 16 },
  title: { flex: 1, fontSize: 15, fontWeight: "700", marginTop: 10 },
  downloadIcon: { width: 36, height: 36, borderRadius: 18, justifyContent: "center", alignItems: "center" },
});
