import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { titleCase } from 'title-case';

import Header from '@/components/Header';
import OfflineBanner from '@/components/NoInternet';
import { FAQ_URL, HELP_EMAIL } from '@/constants/links';
import { useTheme } from '@/hooks/useTheme';

const FAQ_CACHE_KEY = 'FAQ_DATA_CACHE';

const getRandomInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const findItemById = (dataArray, id) => {
  for (const item of dataArray) {
    if (item.id === id) return item;
    if (item.children) {
      const found = findItemById(item.children, id);
      if (found) return found;
    }
  }
  return null;
};

const flattenSearchableFaq = (dataArray, parentTopic = null, acc = []) => {
  dataArray.forEach((item, idx) => {
    const normalized = {
      ...item,
      id: item.id || `${parentTopic || 'root'}-${idx}`,
      label: item.question,
      parentTopic,
    };
    if (item.answer) acc.push(normalized);
    if (Array.isArray(item.children) && item.children.length > 0) {
      flattenSearchableFaq(item.children, item.question, acc);
    }
  });
  return acc;
};

const getBotResponse = (type, firstName, customTopic = null) => {
  const hrs = new Date().getHours();
  const timeGreeting = hrs < 12 ? 'Good morning' : hrs < 18 ? 'Good afternoon' : 'Good evening';

  const pools = {
    greetings: [
      `👋 ${timeGreeting}, ${firstName}! I'm your Saathi, ArsdSaathi. What can I help you navigate today?`,
      `Hey there, ${firstName}! ArsdSaathi at your service. What are we looking for?`,
      `Glad to see you, ${firstName}! How can I make your day a little easier?`,
      `${timeGreeting}! How can I help you, ${firstName}?`,
    ],
    resets: [
      `Sure thing! Choose the next area you'd like to explore:`,
      `Happy to help. What else is on your mind, ${firstName}?`,
      `Alright ${firstName}, what are we diving into next?`,
      `Got more queries? ArsdSaathi is here!`,
    ],
    branch: [
      `Got it. What specifically about "${customTopic}" do you need help with?`,
      `Ah, "${customTopic}". Which of these fits your issue?`,
      `Let's narrow "${customTopic}" down a bit:`,
      `What's your concern under "${customTopic}"?`,
    ],
  };

  const pool = pools[type] || pools.greetings;
  return pool[getRandomInt(0, pool.length - 1)];
};

export default function FaqTab({ navigation }) {
  const { theme } = useTheme();
  const scrollViewRef = useRef(null);
  const searchInputRef = useRef(null);
  const timersRef = useRef([]);

  const [rawFaqData, setRawFaqData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [currentOptions, setCurrentOptions] = useState([]);
  const [studentInfo, setStudentInfo] = useState({ firstName: 'Student', fullName: '', rollNo: '' });
  const [isTyping, setIsTyping] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const scheduleTimer = useCallback((fn, delay) => {
    const id = setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, delay);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  }, []);

  useEffect(() => () => clearAllTimers(), [clearAllTimers]);

  const mapRootOptions = useCallback(
    (faqList) =>
      faqList.map((item, idx) => ({
        ...item,
        id: item.id || `q-${idx}`,
        label: item.question,
      })),
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    const initializeScreen = async () => {
      try {
        const [[, basicRaw], [, cachedFaqRaw]] = await AsyncStorage.multiGet([
          'BASIC_DETAILS',
          FAQ_CACHE_KEY,
        ]);

        const basic = basicRaw ? JSON.parse(basicRaw) : null;
        const fullName = basic?.name || '';
        const rollNo = basic?.rollNo || '';
        const firstName = fullName
          ? titleCase(fullName.trim().split(/\s+/)[0].toLowerCase())
          : 'Student';

        setStudentInfo({ firstName, fullName, rollNo });

        let faqList = [];
        try {
          const res = await fetch(`${FAQ_URL}?t=${Date.now()}`, { signal: controller.signal });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          faqList = await res.json();
          await AsyncStorage.setItem(FAQ_CACHE_KEY, JSON.stringify(faqList));
        } catch {
          if (cachedFaqRaw) faqList = JSON.parse(cachedFaqRaw);
        }

        const safeList = Array.isArray(faqList) ? faqList : [];
        setRawFaqData(safeList);

        scheduleTimer(() => {
          const welcomeText =
            safeList.length > 0
              ? getBotResponse('greetings', firstName)
              : `Hi ${firstName}! Couldn't load FAQs right now. Tap the mail icon above to reach us directly.`;

          setMessages([{ id: 'welcome', sender: 'bot', text: welcomeText }]);
          setCurrentOptions(mapRootOptions(safeList));
          AccessibilityInfo.announceForAccessibility(welcomeText);
        }, 300);
      } catch (err) {
        console.error('FAQ Initialization Error:', err);
      } finally {
        clearTimeout(timeoutId);
        setLoading(false);
      }
    };

    initializeScreen();
    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
  }, [mapRootOptions, scheduleTimer]);

  const searchableItems = useMemo(() => flattenSearchableFaq(rawFaqData), [rawFaqData]);

  const filteredSearchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return searchableItems.filter(
      (item) =>
        item.question?.toLowerCase().includes(q) ||
        item.answer?.toLowerCase().includes(q) ||
        item.parentTopic?.toLowerCase().includes(q)
    );
  }, [searchQuery, searchableItems]);

  const handleFeedback = useCallback(() => {
    const prefilledQ = searchQuery.trim() ? `${searchQuery.trim()}\n` : '\n';
    const body = `Name: ${studentInfo.fullName}\nRoll Number: ${studentInfo.rollNo}\nQuestion: ${prefilledQ}`;
    Linking.openURL(
      `mailto:${HELP_EMAIL}?subject=${encodeURIComponent('ArsdSaathi FAQ Suggestion')}&body=${encodeURIComponent(body)}`
    );
  }, [searchQuery, studentInfo.fullName, studentInfo.rollNo]);

  const closeSearch = useCallback(() => {
    Keyboard.dismiss();
    setSearchQuery('');
    setSearchOpen(false);
  }, []);

  const openSearch = useCallback(() => {
    Haptics.selectionAsync();
    setSearchOpen(true);
    scheduleTimer(() => searchInputRef.current?.focus(), 80);
  }, [scheduleTimer]);

  const handleOptionSelect = useCallback(
    (option) => {
      Keyboard.dismiss();
      Haptics.selectionAsync();
      clearAllTimers();

      if (searchOpen || searchQuery) {
        setSearchQuery('');
        setSearchOpen(false);
      }

      setCurrentOptions([]);
      setMessages((prev) => [
        ...prev,
        { id: `user-${Date.now()}`, sender: 'user', text: option.label },
      ]);
      setIsTyping(true);

      scheduleTimer(() => {
        if (option.children && option.children.length > 0) {
          setIsTyping(false);
          const reply = getBotResponse('branch', studentInfo.firstName, option.label);
          setMessages((prev) => [...prev, { id: `bot-${Date.now()}`, sender: 'bot', text: reply }]);
          setCurrentOptions([
            ...option.children.map((c, i) => ({
              ...c,
              id: c.id || `sub-${Date.now()}-${i}`,
              label: c.question,
            })),
            { id: 'reset-root', label: 'Back to Main Menu', isReset: true, icon: 'arrow-back' },
          ]);
          AccessibilityInfo.announceForAccessibility(reply);
        } else if (option.answer) {
          const textChunks = option.answer
            .split('\n\n')
            .map((t) => t.trim())
            .filter(Boolean);

          let currentDelay = 0;

          textChunks.forEach((chunk, index) => {
            const typingDuration = Math.min(Math.max(chunk.length * 8, 500), 1400);

            scheduleTimer(() => {
              setIsTyping(true);
              scheduleTimer(() => {
                setMessages((prev) => [
                  ...prev,
                  { id: `bot-${Date.now()}-${index}`, sender: 'bot', text: chunk },
                ]);
                setIsTyping(false);
                AccessibilityInfo.announceForAccessibility(chunk);

                if (index === textChunks.length - 1) {
                  const recommendedChips = (option.relatedIds || [])
                    .map((relId) => findItemById(rawFaqData, relId))
                    .filter(Boolean)
                    .map((f) => ({
                      ...f,
                      label: f.question,
                      isRelated: true,
                    }));

                  setCurrentOptions([
                    ...recommendedChips,
                    { id: 'reset-root', label: 'Ask another question', isReset: true, icon: 'refresh' },
                  ]);
                }
              }, typingDuration);
            }, currentDelay);

            currentDelay += Math.min(Math.max(chunk.length * 8, 500), 1000) + 400;
          });
        }
      }, option.answer ? getRandomInt(600, 900) : 450);
    },
    [clearAllTimers, rawFaqData, scheduleTimer, searchOpen, searchQuery, studentInfo.firstName]
  );

  const resetToMainMenu = useCallback(
    (fullRestart = false) => {
      Keyboard.dismiss();
      Haptics.selectionAsync();
      clearAllTimers();
      setSearchQuery('');
      setSearchOpen(false);
      setCurrentOptions([]);

      if (fullRestart) {
        const greeting = getBotResponse('greetings', studentInfo.firstName);
        setIsTyping(false);
        setMessages([{ id: `welcome-${Date.now()}`, sender: 'bot', text: greeting }]);
        setCurrentOptions(mapRootOptions(rawFaqData));
        AccessibilityInfo.announceForAccessibility(`Chat restarted. ${greeting}`);
        return;
      }

      setIsTyping(true);
      scheduleTimer(() => {
        const resetMsg = getBotResponse('resets', studentInfo.firstName);
        setIsTyping(false);
        setMessages((prev) => [...prev, { id: `bot-${Date.now()}`, sender: 'bot', text: resetMsg }]);
        setCurrentOptions(mapRootOptions(rawFaqData));
        AccessibilityInfo.announceForAccessibility(resetMsg);
      }, 500);
    },
    [clearAllTimers, mapRootOptions, rawFaqData, scheduleTimer, studentInfo.firstName]
  );

  const isSearching = searchQuery.trim().length > 0;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <Header screenName="Your ArsdSaathi" navigation={navigation} />

      {/* Minimal Utility Strip: Search toggle + Restart + Email Support */}
      {!loading && (
        <View style={styles.toolbarRow}>
          {searchOpen ? (
            <View
              style={[
                styles.searchBox,
                { backgroundColor: theme.card, borderColor: theme.primary },
              ]}
            >
              <Ionicons name="search-outline" size={17} color={theme.primary} importantForAccessibility="no" />
              <TextInput
                ref={searchInputRef}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search any question..."
                placeholderTextColor={theme.secondary}
                style={[styles.searchInput, { color: theme.text }]}
                returnKeyType="search"
                accessibilityRole="search"
                accessibilityLabel="Search frequently asked questions"
              />
              <TouchableOpacity
                onPress={closeSearch}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Close search"
              >
                <Ionicons name="close-circle" size={19} color={theme.secondary} importantForAccessibility="no" />
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.compactActionsRow}>
              {rawFaqData.length > 0 && (
                <TouchableOpacity
                  onPress={openSearch}
                  activeOpacity={0.75}
                  style={[styles.pillAction, { backgroundColor: theme.card, borderColor: theme.secondary }]}
                  accessibilityRole="button"
                  accessibilityLabel="Search questions"
                >
                  <Ionicons name="search-outline" size={16} color={theme.primary} importantForAccessibility="no" />
                  <Text style={[styles.pillActionText, { color: theme.text }]} importantForAccessibility="no">
                    Search
                  </Text>
                </TouchableOpacity>
              )}

              <View style={{ flexDirection: 'row', gap: 8 }}>
                {messages.length > 1 && (
                  <TouchableOpacity
                    onPress={() => resetToMainMenu(true)}
                    activeOpacity={0.75}
                    style={[styles.iconAction, { backgroundColor: theme.card, borderColor: theme.secondary }]}
                    accessibilityRole="button"
                    accessibilityLabel="Restart chat"
                  >
                    <Ionicons name="refresh-outline" size={18} color={theme.primary} importantForAccessibility="no" />
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  onPress={handleFeedback}
                  activeOpacity={0.75}
                  style={[styles.iconAction, { backgroundColor: theme.card, borderColor: theme.secondary }]}
                  accessibilityRole="button"
                  accessibilityLabel="Can't find your answer? Email Us!"
                >
                  <Ionicons name="mail-outline" size={18} color={theme.primary} importantForAccessibility="no" />
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      )}

      {/* Search Results View (Option 2: swaps in cleanly when typing) */}
      {isSearching && (
        <ScrollView
          contentContainerStyle={styles.searchResultsScroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text
            style={[styles.searchResultsTitle, { color: theme.secondary }]}
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
          >
            {filteredSearchResults.length > 0
              ? `Matching Questions (${filteredSearchResults.length})`
              : `No matches for "${searchQuery.trim()}"`}
          </Text>

          {filteredSearchResults.length > 0 ? (
            <View style={styles.listGap}>
              {filteredSearchResults.map((opt) => (
                <TouchableOpacity
                  key={opt.id}
                  style={[
                    styles.searchResultItem,
                    { backgroundColor: theme.card, borderColor: theme.primary },
                  ]}
                  activeOpacity={0.75}
                  onPress={() => handleOptionSelect(opt)}
                  accessibilityRole="button"
                  accessibilityLabel={`${opt.parentTopic ? `${opt.parentTopic}: ` : ''}${opt.label}`}
                >
                  <View style={{ flex: 1, marginRight: 10 }} importantForAccessibility="no-hide-descendants">
                    {opt.parentTopic && (
                      <Text style={[styles.parentTopicTag, { color: theme.primary }]} numberOfLines={1}>
                        {opt.parentTopic}
                      </Text>
                    )}
                    <Text style={[styles.optionChipText, { color: theme.text }]}>{opt.label}</Text>
                  </View>
                  <Ionicons name="arrow-forward" size={16} color={theme.primary} importantForAccessibility="no" />
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <View style={[styles.emptySearchBox, { backgroundColor: theme.card, borderColor: theme.separator }]}>
              <Text style={[styles.emptySearchTitle, { color: theme.text }]}>No matching FAQ found</Text>
              <TouchableOpacity
                onPress={handleFeedback}
                style={[styles.pillAction, { borderColor: theme.primary, marginTop: 8 }]}
                accessibilityRole="button"
                accessibilityLabel="Email your question to support"
              >
                <Ionicons name="mail-outline" size={15} color={theme.primary} importantForAccessibility="no" />
                <Text style={[styles.pillActionText, { color: theme.primary }]} importantForAccessibility="no">
                  Email your question
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}

      {/* Main Chat View */}
      <ScrollView
        ref={scrollViewRef}
        style={{ display: isSearching ? 'none' : 'flex' }}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => {
          if (!isSearching) scrollViewRef.current?.scrollToEnd({ animated: true });
        }}
      >
        {loading ? (
          <View style={styles.loaderCenter}>
            <ActivityIndicator
              size="large"
              color={theme.primary}
              accessibilityRole="progressbar"
              accessibilityLabel="Loading chat"
            />
          </View>
        ) : (
          <View style={styles.chatBody}>
            {messages.map((msg, idx) => {
              const isBot = msg.sender === 'bot';
              const prevIsBot = idx > 0 && messages[idx - 1].sender === 'bot';
              const showBotAvatar = isBot && !prevIsBot;

              return (
                <View
                  key={msg.id}
                  style={[
                    styles.bubbleWrapper,
                    isBot ? styles.wrapperLeft : styles.wrapperRight,
                    prevIsBot && isBot ? { marginTop: 2 } : null,
                  ]}
                >
                  {isBot && (
                    showBotAvatar ? (
                      <View
                        style={[
                          styles.botIconContainer,
                          { backgroundColor: theme.card, borderColor: theme.primary },
                        ]}
                        importantForAccessibility="no"
                      >
                        <Ionicons name="sparkles" size={14} color={theme.primary} />
                      </View>
                    ) : (
                      <View style={styles.avatarSpacer} importantForAccessibility="no" />
                    )
                  )}
                  <View
                    style={[
                      styles.messageBubble,
                      isBot
                        ? {
                            backgroundColor: theme.card,
                            borderColor: theme.secondary,
                            borderWidth: 0.8,
                            borderBottomLeftRadius: 6,
                          }
                        : {
                            backgroundColor: theme.primary,
                            borderBottomRightRadius: 6,
                          },
                    ]}
                    accessible={true}
                    accessibilityRole="text"
                    accessibilityLabel={`${isBot ? 'ArsdSaathi:' : 'You:'} ${msg.text}`}
                    importantForAccessibility="no-hide-descendants"
                  >
                    <Text selectable style={[styles.messageText, { color: isBot ? theme.text : theme.card }]}>
                      {msg.text}
                    </Text>
                  </View>
                </View>
              );
            })}

            {isTyping && (
              <View
                style={[styles.bubbleWrapper, styles.wrapperLeft]}
                accessible={true}
                accessibilityState={{ busy: true }}
                accessibilityLiveRegion="polite"
                accessibilityLabel="ArsdSaathi is typing"
              >
                <View
                  style={[
                    styles.botIconContainer,
                    { backgroundColor: theme.card, borderColor: theme.primary },
                  ]}
                  importantForAccessibility="no"
                >
                  <Ionicons name="sparkles" size={14} color={theme.primary} />
                </View>
                <View
                  style={[
                    styles.messageBubble,
                    styles.typingBubble,
                    { backgroundColor: theme.card, borderColor: theme.secondary, borderWidth: 0.8 },
                  ]}
                  importantForAccessibility="no"
                >
                  <ActivityIndicator size="small" color={theme.primary} />
                </View>
              </View>
            )}

            {/* Compact Right-Aligned Quick-Reply Chips */}
            {!isTyping && currentOptions.length > 0 && (
              <View style={styles.optionsSection}>
                {currentOptions.map((opt) => {
                  const isAction = Boolean(opt.isReset);
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[
                        styles.quickReplyChip,
                        isAction
                          ? {
                              backgroundColor: theme.primary,
                              borderColor: theme.primary,
                            }
                          : {
                              backgroundColor: theme.card,
                              borderColor: theme.primary,
                            },
                      ]}
                      activeOpacity={0.75}
                      onPress={() => (isAction ? resetToMainMenu(false) : handleOptionSelect(opt))}
                      accessibilityRole="button"
                      accessibilityLabel={opt.isRelated ? `Related: ${opt.label}` : opt.label}
                    >
                      {opt.isRelated && (
                        <Ionicons
                          name="bulb-outline"
                          size={14}
                          color={theme.primary}
                          importantForAccessibility="no"
                        />
                      )}
                      <Text
                        style={[
                          styles.optionChipText,
                          { color: isAction ? theme.card : theme.text },
                        ]}
                      >
                        {opt.label}
                      </Text>
                      <Ionicons
                        name={isAction ? opt.icon || 'refresh' : 'chevron-forward'}
                        size={15}
                        color={isAction ? theme.card : theme.primary}
                        importantForAccessibility="no"
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      <OfflineBanner />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16 },
  toolbarRow: {
    marginBottom: 8,
  },
  compactActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pillAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
  },
  pillActionText: {
    fontSize: 13,
    fontWeight: '600',
  },
  iconAction: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1.2,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    height: '100%',
  },
  searchResultsScroll: {
    flexGrow: 1,
    paddingTop: 4,
    paddingBottom: 28,
  },
  searchResultsTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  listGap: { gap: 8 },
  searchResultItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 11, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1 },
  searchAnswerPreview: { fontSize: 12.5, lineHeight: 17, marginTop: 3 },
  emptySearchBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 24, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1 },
  emptySearchTitle: { fontSize: 14, fontWeight: '700' },
  scrollContent: { flexGrow: 1, paddingBottom: 28, paddingTop: 4 },
  loaderCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  chatBody: { flex: 1 },
  bubbleWrapper: { width: '100%', marginVertical: 5, flexDirection: 'row', alignItems: 'flex-end' },
  wrapperLeft: { justifyContent: 'flex-start', paddingRight: '14%' },
  wrapperRight: { justifyContent: 'flex-end', paddingLeft: '16%' },
  botIconContainer: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginRight: 8 },
  avatarSpacer: { width: 28, marginRight: 8 },
  messageBubble: { flexShrink: 1, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  typingBubble: { paddingVertical: 10, paddingHorizontal: 16, borderBottomLeftRadius: 6 },
  messageText: { fontSize: 14.5, fontWeight: '500', lineHeight: 21 },
  optionsSection: { marginTop: 12, gap: 8, alignItems: 'flex-end', paddingLeft: '10%' },
  quickReplyChip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, maxWidth: '100%' },
  parentTopicTag: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 2 },
  optionChipText: { fontSize: 13.5, fontWeight: '700', flexShrink: 1, lineHeight: 19 },
});
