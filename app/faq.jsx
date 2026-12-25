import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
import * as Animatable from 'react-native-animatable';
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

const formatTime = (iso) =>
  iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

const getTodayDateString = () =>
  `Today, ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;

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
    if (item.answer) {
      acc.push(normalized);
    }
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
      `What's up, ${firstName}! Pick a topic below or search your query.`,
      `${timeGreeting}! How can I help you today, ${firstName}?`,
    ],
    resets: [
      `Sure thing! Choose the next area you'd like to explore:`,
      `Happy to help. What else is on your mind, ${firstName}?`,
      `Alright ${firstName}, what are we diving into next?`,
      `Where should we go next?`,
      `Got more queries? ArsdSaathi is right here!`,
    ],
    branch: [
      `Got it. What specifically about "${customTopic}" do you need help with?`,
      `Ah, "${customTopic}". Which of these fits your issue?`,
      `Let's narrow "${customTopic}" down a bit. Select an option:`,
      `Select the most appropriate option, ${firstName}:`,
      `I got your back! What's your concern under "${customTopic}"?`,
    ],
  };

  const pool = pools[type] || pools.greetings;
  return pool[getRandomInt(0, pool.length - 1)];
};

export default function FaqTab({ navigation }) {
  const { theme } = useTheme();
  const scrollViewRef = useRef(null);
  const timersRef = useRef([]);

  const [rawFaqData, setRawFaqData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [currentOptions, setCurrentOptions] = useState([]);
  const [studentInfo, setStudentInfo] = useState({ firstName: 'Student', fullName: '', rollNo: '' });
  const [isTyping, setIsTyping] = useState(false);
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

  useEffect(() => {
    return () => clearAllTimers();
  }, [clearAllTimers]);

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
          if (cachedFaqRaw) {
            faqList = JSON.parse(cachedFaqRaw);
          }
        }

        setRawFaqData(Array.isArray(faqList) ? faqList : []);

        scheduleTimer(() => {
          const welcomeText =
            faqList.length > 0
              ? getBotResponse('greetings', firstName)
              : `Hi ${firstName}! I couldn't load the FAQ topics right now. Check your connection or tap "Email Us" below for direct help.`;

          setMessages([
            {
              id: 'welcome',
              sender: 'bot',
              text: welcomeText,
              timestamp: new Date().toISOString(),
            },
          ]);
          setCurrentOptions(mapRootOptions(faqList));
        }, 220);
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

  const handleOptionSelect = useCallback(
    (option) => {
      Keyboard.dismiss();
      Haptics.selectionAsync();
      clearAllTimers();

      if (searchQuery) setSearchQuery('');
      setCurrentOptions([]);
      setMessages((prev) => [
        ...prev,
        {
          id: `user-${Date.now()}`,
          sender: 'user',
          text: option.label,
          timestamp: new Date().toISOString(),
        },
      ]);
      setIsTyping(true);

      const initialDelay = option.answer ? getRandomInt(450, 700) : 350;

      scheduleTimer(() => {
        if (option.children && option.children.length > 0) {
          setIsTyping(false);
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          setMessages((prev) => [
            ...prev,
            {
              id: `bot-${Date.now()}`,
              sender: 'bot',
              text: getBotResponse('branch', studentInfo.firstName, option.label),
              timestamp: new Date().toISOString(),
            },
          ]);
          setCurrentOptions([
            ...option.children.map((c, i) => ({
              ...c,
              id: c.id || `sub-${Date.now()}-${i}`,
              label: c.question,
            })),
            { id: 'reset-root', label: 'Back to Main Menu', isReset: true, icon: 'arrow-back' },
          ]);
        } else if (option.answer) {
          const textChunks = option.answer
            .split('\n\n')
            .map((t) => t.trim())
            .filter(Boolean);

          let accumulatedDelay = 0;

          textChunks.forEach((chunk, index) => {
            const typingDuration = Math.min(Math.max(chunk.length * 6, 380), 1100);

            scheduleTimer(() => {
              setIsTyping(true);
              scheduleTimer(() => {
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `bot-${Date.now()}-${index}`,
                    sender: 'bot',
                    text: chunk,
                    timestamp: new Date().toISOString(),
                  },
                ]);
                setIsTyping(false);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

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
            }, accumulatedDelay);

            accumulatedDelay += typingDuration + 280;
          });
        }
      }, initialDelay);
    },
    [clearAllTimers, rawFaqData, scheduleTimer, searchQuery, studentInfo.firstName]
  );

  const resetToMainMenu = useCallback(
    (fullRestart = false) => {
      Keyboard.dismiss();
      Haptics.selectionAsync();
      clearAllTimers();
      setSearchQuery('');
      setCurrentOptions([]);

      if (fullRestart) {
        setIsTyping(false);
        setMessages([
          {
            id: `welcome-${Date.now()}`,
            sender: 'bot',
            text: getBotResponse('greetings', studentInfo.firstName),
            timestamp: new Date().toISOString(),
          },
        ]);
        setCurrentOptions(mapRootOptions(rawFaqData));
        return;
      }

      setIsTyping(true);
      scheduleTimer(() => {
        setIsTyping(false);
        setMessages((prev) => [
          ...prev,
          {
            id: `bot-${Date.now()}`,
            sender: 'bot',
            text: getBotResponse('resets', studentInfo.firstName),
            timestamp: new Date().toISOString(),
          },
        ]);
        setCurrentOptions(mapRootOptions(rawFaqData));
      }, 380);
    },
    [clearAllTimers, mapRootOptions, rawFaqData, scheduleTimer, studentInfo.firstName]
  );

  const displayedOptions = searchQuery.trim().length > 0 ? filteredSearchResults : currentOptions;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <Header screenName="Your ArsdSaathi" navigation={navigation} />

      {/* Quick Search & Restart Bar */}
      {!loading && rawFaqData.length > 0 && (
        <View style={styles.toolbarRow}>
          <View
            style={[
              styles.searchBox,
              { backgroundColor: theme.card, borderColor: theme.primary},
            ]}
          >
            <Ionicons name="search-outline" size={17} color={theme.secondary} importantForAccessibility="no" />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search attendance, admit card, fees..."
              placeholderTextColor={theme.secondary}
              style={[styles.searchInput, { color: theme.text }]}
              returnKeyType="search"
              accessibilityLabel="Search frequently asked questions"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close-circle" size={18} color={theme.secondary} />
              </TouchableOpacity>
            )}
          </View>

          {messages.length > 1 && (
            <TouchableOpacity
              onPress={() => resetToMainMenu(true)}
              style={[styles.restartBtn, { backgroundColor: theme.card, borderColor: theme.primary }]}
              accessibilityRole="button"
              accessibilityLabel="Restart chat"
            >
              <Ionicons name="refresh-outline" size={20} color={theme.primary} />
            </TouchableOpacity>
          )}
        </View>
      )}

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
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
            {messages.length > 0 && (
              <View style={[styles.datePill]}>
                <Text style={[styles.dateHeader, { color: theme.secondary }]} accessibilityRole="header">
                  {getTodayDateString()}
                </Text>
              </View>
            )}

            {messages.map((msg) => {
              const isBot = msg.sender === 'bot';
              return (
                <Animatable.View
                  key={msg.id}
                  animation={isBot ? 'fadeInLeft' : 'fadeInRight'}
                  duration={280}
                  useNativeDriver
                  style={[styles.bubbleWrapper, isBot ? styles.wrapperLeft : styles.wrapperRight]}
                >
                  {isBot && (
                    <View
                      style={[
                        styles.botIconContainer,
                        { backgroundColor: theme.primary + '18', borderColor: theme.primary + '35' },
                      ]}
                      importantForAccessibility="no"
                    >
                      <Ionicons name="sparkles" size={15} color={theme.primary} />
                    </View>
                  )}
                  <View
                    style={[
                      styles.messageBubble,
                      isBot
                        ? {
                            backgroundColor: theme.card,
                            borderColor: theme.secondary,
                            borderWidth: .5,
                            borderBottomLeftRadius: 6,
                          }
                        : {
                            backgroundColor: theme.primary,
                            borderBottomRightRadius: 6,
                          },
                    ]}
                    accessible={true}
                    accessibilityRole="text"
                    accessibilityLabel={`${isBot ? 'Bot says:' : 'You asked:'} ${msg.text}. Sent at ${formatTime(msg.timestamp)}.`}
                    importantForAccessibility="no-hide-descendants"
                  >
                    <Text selectable style={[styles.messageText, { color: isBot ? theme.text : theme.background }]}>
                      {msg.text}
                    </Text>
                    <Text style={[styles.timestampText, { color: isBot ? theme.secondary : theme.background }]}>
                      {formatTime(msg.timestamp)}
                    </Text>
                  </View>
                </Animatable.View>
              );
            })}

            {isTyping && (
              <Animatable.View
                animation="fadeIn"
                duration={180}
                style={[styles.bubbleWrapper, styles.wrapperLeft]}
                accessible={true}
                accessibilityState={{ busy: true }}
                accessibilityLiveRegion="polite"
                accessibilityLabel="Bot is typing a response"
              >
                <View
                  style={[
                    styles.botIconContainer,
                    { backgroundColor: theme.primary + '18', borderColor: theme.primary + '35' },
                  ]}
                  importantForAccessibility="no"
                >
                  <Ionicons name="sparkles" size={15} color={theme.primary} />
                </View>
                <View
                  style={[
                    styles.messageBubble,
                    styles.typingBubble,
                    { backgroundColor: theme.card, borderColor: theme.separator, borderWidth: 1 },
                  ]}
                  importantForAccessibility="no"
                >
                  <ActivityIndicator size="small" color={theme.primary} />
                  <Text style={{ color: theme.secondary, fontSize: 12, fontWeight: '600' }}>Typing...</Text>
                </View>
              </Animatable.View>
            )}

            {!isTyping && (
              <View style={styles.optionsSection}>
                {searchQuery.trim().length > 0 && (
                  <Text style={[styles.optionsSectionHint, { color: theme.secondary }]}>
                    {displayedOptions.length > 0
                      ? `Matching questions (${displayedOptions.length})`
                      : `No matches for "${searchQuery.trim()}"`}
                  </Text>
                )}

                {displayedOptions.length > 0 && (
                  <Animatable.View animation="fadeInUp" duration={220} style={styles.optionsWrapper}>
                    {displayedOptions.map((opt) => {
                      const isAction = Boolean(opt.isReset);
                      return (
                        <TouchableOpacity
                          key={opt.id}
                          style={[
                            styles.optionChipButton,
                            isAction
                              ? {
                                  backgroundColor: theme.primary + '14',
                                  borderColor: theme.primary,
                                }
                              : {
                                  backgroundColor: theme.card,
                                  borderColor: theme.primary + '55',
                                },
                          ]}
                          activeOpacity={0.75}
                          onPress={() => (isAction ? resetToMainMenu(false) : handleOptionSelect(opt))}
                          accessibilityRole="button"
                          accessibilityLabel={opt.label}
                          accessibilityHint="Double tap to select this option"
                        >
                          <View style={{ flex: 1, marginRight: 10 }} importantForAccessibility="no-hide-descendants">
                            {opt.parentTopic && searchQuery.trim().length > 0 && (
                              <Text style={[styles.parentTopicTag, { color: theme.secondary }]} numberOfLines={1}>
                                {opt.parentTopic}
                              </Text>
                            )}
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              {opt.isRelated && (
                                <Ionicons name="bulb-outline" size={15} color={theme.primary} />
                              )}
                              <Text
                                style={[
                                  styles.optionChipText,
                                  { color: isAction ? theme.primary : theme.text },
                                ]}
                              >
                                {opt.label}
                              </Text>
                            </View>
                          </View>

                          <View
                            style={[
                              styles.optionIconBadge,
                              { backgroundColor: isAction ? theme.primary : theme.primary + '15' },
                            ]}
                            importantForAccessibility="no"
                          >
                            <Ionicons
                              name={isAction ? opt.icon || 'refresh' : 'arrow-forward'}
                              size={14}
                              color={isAction ? theme.background : theme.primary}
                            />
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </Animatable.View>
                )}
              </View>
            )}
          </View>
        )}

        <Animatable.View animation="fadeIn" delay={400} useNativeDriver style={styles.footerLegal}>
          <TouchableOpacity
            style={[styles.supportCard, { backgroundColor: theme.card, borderColor: theme.separator }]}
            onPress={handleFeedback}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Can't find your answer? Email Us!"
          >
            <Ionicons name="mail-outline" size={16} color={theme.primary} importantForAccessibility="no" />
            <Text style={[styles.footerLink, { color: theme.primary }]} importantForAccessibility="no">
              {"Can't find your answer? Email Us!"}
            </Text>
          </TouchableOpacity>
        </Animatable.View>
      </ScrollView>

      <OfflineBanner />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16 },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 42,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
    height: '100%',
  },
  restartBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: { flexGrow: 1, paddingBottom: 30, paddingTop: 6 },
  loaderCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  chatBody: { flex: 1, flexDirection: 'column' },
  datePill: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    marginVertical: 8,
  },
  dateHeader: { textAlign: 'center', fontSize: 11.5, fontWeight: '700' },
  bubbleWrapper: { width: '100%', marginVertical: 5, flexDirection: 'row', alignItems: 'flex-end' },
  wrapperLeft: { justifyContent: 'flex-start', paddingRight: '16%' },
  wrapperRight: { justifyContent: 'flex-end', paddingLeft: '18%' },
  botIconContainer: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  messageBubble: {
    flexShrink: 1,
    paddingHorizontal: 15,
    paddingTop: 11,
    paddingBottom: 8,
    borderRadius: 18,
  },
  typingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomLeftRadius: 6,
  },
  messageText: { fontSize: 14.5, fontWeight: '500', lineHeight: 21 },
  timestampText: { fontSize: 10, marginTop: 4, alignSelf: 'flex-end', opacity: 0.7 },
  optionsSection: { marginTop: 14, marginBottom: 8 },
  optionsSectionHint: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'right',
    paddingRight: 4,
  },
  optionsWrapper: { gap: 9, alignItems: 'flex-end', paddingLeft: '8%' },
  optionChipButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    width: '100%',
  },
  parentTopicTag: {
    fontSize: 10.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  optionChipText: { fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  optionIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerLegal: { alignItems: 'center', marginTop: 22 },
  supportCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
  },
  footerLink: { fontSize: 13.5, fontWeight: '700' },
});
