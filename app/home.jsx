import OfflineBanner from '@/components/NoInternet';
import MenuDrawer from '@/components/MenuDrawer';
import PrivacyModal from '@/components/PrivacyModal';
import TermsModal from '@/components/TermsModal';
import { CREDITS_JSON_URL, DEV_MESSAGE_URL, FOOTER_JSON_URL, HELP_EMAIL, PRIVACY_URL, TERMS_URL } from '@/constants/links';
import { Colors } from '@/constants/themeStyle';
import { useTheme } from '@/hooks/useTheme';
import ArsdScraper from '@/services/ArsdScraper';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CheckBox from 'expo-checkbox';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Dimensions, Image, Modal, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Animatable from 'react-native-animatable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { titleCase } from 'title-case';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = SCREEN_WIDTH * 0.62;
const CARD_GAP = 14;
const THEME_COLUMNS = 3;

const calculateSubjectStats = (att) => {
  if (!att) return {};
  const subMap = {};
  const processRows = (rows) => {
    if (!rows || !Array.isArray(rows)) return { attended: 0, held: 0 };
    let attended = 0;
    let held = 0;
    rows.forEach((r) => {
      const a = parseInt(r['Final Lect. Attended'] || r['LECT_ATTD'] || r['Lecture Attended'] || 0, 10);
      const h = parseInt(r['Final Lect. Held'] || r['LECT_HELD'] || r['Lecture Delivered'] || 0, 10);
      if (!isNaN(a)) attended += a;
      if (!isNaN(h)) held += h;
    });
    return { attended, held };
  };

  const allSubjects = new Set([
    ...Object.keys(att.theory || {}),
    ...Object.keys(att.practical || {}),
  ]);

  allSubjects.forEach((sub) => {
    const th = processRows(att.theory?.[sub]);
    const pr = processRows(att.practical?.[sub]);
    const totalAtt = th.attended + pr.attended;
    const totalHeld = th.held + pr.held;
    const percentage = totalHeld > 0 ? parseFloat(((totalAtt / totalHeld) * 100).toFixed(1)) : null;
    subMap[sub.trim().toLowerCase()] = { percentage, totalAtt, totalHeld };
  });
  return subMap;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const FAB_ACTIONS = [
  { text: 'Timetable', position: 2, icon: 'calendar', navigate: 'Timetable' },
  { text: 'Scholarships', position: 5, icon: 'medal', navigate: 'Scholarship' },
  { text: "What's New", position: 6, icon: 'build', navigate: 'Whatsnew' },
  { text: 'Ask ArsdSaathi', position: 7, icon: 'help-circle', navigate: 'Faq' },
  { text: 'HelpDesk', position: 8, icon: 'call', navigate: 'Helpdesk' },
];

const getTodayDayMonth = () => {
  const d = new Date();
  return `${d.getDate()}-${d.getMonth() + 1}`;
};

const parseTimeToMinutes = (timeStr) => {
  if (!timeStr) return 0;
  const [time, modifier] = timeStr.split(' ');
  let [hours, minutes] = time.split(':').map(Number);
  if (hours === 12) hours = 0;
  if (modifier === 'PM') hours += 12;
  return hours * 60 + minutes;
};

const getTodaysRemainingClasses = (timetableData) => {
  if (!timetableData) return [];
  const now = new Date();
  const currentDay = now.getDay();
  if (currentDay === 0) return [];
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const todayClasses = timetableData[currentDay - 1] || [];
  if (todayClasses.length === 0) return [];
  return [...todayClasses]
    .sort((a, b) => parseTimeToMinutes(a.slot) - parseTimeToMinutes(b.slot))
    .filter((cls) => parseTimeToMinutes(cls.slot) > currentMinutes - 10);
};

const fetchJsonWithCache = async (url, cacheKey, signal, timeoutMs = 5000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onParentAbort = () => controller.abort();
  signal?.addEventListener('abort', onParentAbort);

  try {
    const res = await fetch(`${url}?t=${Date.now()}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    await AsyncStorage.setItem(cacheKey, JSON.stringify(json));
    return json;
  } catch (err) {
    if (err.name === 'AbortError') return null;
    const cached = await AsyncStorage.getItem(cacheKey);
    return cached ? JSON.parse(cached) : null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
  }
};

const handleFeedback = () =>
  Linking.openURL(`mailto:${HELP_EMAIL}?subject=ArsdSaathi Feedback&body=Name: \nRoll Number: \nScreenshots: \n\nIssue/Feedback: `);

const openSafeUrl = (url) => {
  if (!url) return;
  Linking.openURL(url).catch((err) => console.log('Failed to open URL:', err));
};

const CreditsItem = ({ item, theme }) => {
  if (!item || !item.name) return null;

  const handleOpenLink = () => {
    if (!item.link) return;
    let formattedUrl = item.link.trim();
    if (formattedUrl.startsWith('https:') && !formattedUrl.startsWith('https://')) {
      formattedUrl = formattedUrl.replace('https:', 'https://');
    } else if (formattedUrl.startsWith('http:') && !formattedUrl.startsWith('http://')) {
      formattedUrl = formattedUrl.replace('http:', 'http://');
    } else if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
      formattedUrl = 'https://' + formattedUrl;
    }
    Linking.openURL(formattedUrl).catch((err) => console.log('Failed to open credits link:', err));
  };

  return (
    <View
      style={[styles.contributorChipWrapper, { width: '48.5%' }]}
      accessible={true}
      accessibilityRole={item.link ? 'link' : 'text'}
      accessibilityLabel={`${item.name}, ${item.role || 'Contributor'}`}
    >
      <TouchableOpacity
        onPress={handleOpenLink}
        disabled={!item.link}
        activeOpacity={0.5}
        style={[styles.contributorChip, { backgroundColor: theme.background + '80', borderColor: theme.primary + '30', width: '100%' }]}
      >
        <View style={styles.contributorInfo} importantForAccessibility="no-hide-descendants">
          <Text style={[styles.contributorName, { color: theme.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          {item.role ? (
            <View style={[styles.roleBadge, { backgroundColor: theme.primary + '15' }]}>
              <Text style={[styles.roleText, { color: theme.primary }]} numberOfLines={1}>
                {item.role}
              </Text>
            </View>
          ) : null}
        </View>
        {item.link ? (
          <Ionicons name="open-outline" size={17} color={theme.primary} style={styles.linkIcon} importantForAccessibility="no" />
        ) : null}
      </TouchableOpacity>
    </View>
  );
};

export default function HomeTab({ route, navigation }) {
  const { theme, themeName, setThemeName, themeMode, cycleThemeMode, isDark } = useTheme();
  const requiresSync = Boolean(route.params?.requiresSync);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const openLegal = (section) => {
    if (section === 'terms') setShowTermsModal(true);
    else setShowPrivacyModal(true);
  };

  const [userData, setUserData] = useState({
    name: 'Loading...',
    rollNo: '...',
    enrollmentNumber: '...',
    percent_attendance: 0,
    mentor_name: 'N/A',
  });
  const [savedCredentials, setSavedCredentials] = useState(null);
  const [devMessage, setDevMessage] = useState(null);
  const [isSyncing, setIsSyncing] = useState(requiresSync);
  const [nextSync, setNextSync] = useState('Never');
  const [refreshing, setRefreshing] = useState(false);
  const [todaysRemainingClasses, setTodaysRemainingClasses] = useState([]);
  const [subjectAttendanceMap, setSubjectAttendanceMap] = useState({});
  const [activeCardIndex, setActiveCardIndex] = useState(0);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [deleteTimetable, setDeleteTimetable] = useState(false);
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [isLicenseExpired, setIsLicenseExpired] = useState(false);
  const [footerLinks, setFooterLinks] = useState({});
  const [creditsData, setCreditsData] = useState([]);
  const [notices, setNotices] = useState([]);

  const loadDashboardState = useCallback(async ({ isInitialBoot = false } = {}) => {
    try {
      const pairs = await AsyncStorage.multiGet([
        'BASIC_DETAILS',
        'USER_CREDENTIALS',
        'ATTENDANCE_DATA',
        'MENTOR_DATA',
        'DATA_TIMESTAMP',
        'TIMETABLE_DATA',
        'SAVED_NOTICES',
        'LAST_SYNC_DATE',
      ]);
      const store = Object.fromEntries(pairs);
      const parse = (key) => (store[key] ? JSON.parse(store[key]) : null);

      const att = parse('ATTENDANCE_DATA');
      if (isInitialBoot && att && !att.theory) {
        await AsyncStorage.multiRemove([
          'USER_CREDENTIALS', 'BASIC_DETAILS', 'ATTENDANCE_DATA',
          'FACULTY_DATA', 'MENTOR_DATA', 'DATA_TIMESTAMP', 'LAST_SYNC_DATE',
        ]);
        Alert.alert(
          'App Updated 🚀',
          "We've upgraded how attendance is tracked. Please log in again to sync your new data.",
          [{ text: 'OK', onPress: () => navigation.reset({ index: 0, routes: [{ name: 'Login' }] }) }]
        );
        return;
      }

      const basic = parse('BASIC_DETAILS');
      const creds = parse('USER_CREDENTIALS');
      const mentor = parse('MENTOR_DATA');
      const timetable = parse('TIMETABLE_DATA');
      const savedNotices = parse('SAVED_NOTICES');

      if (creds) setSavedCredentials(creds);
      if (att) setSubjectAttendanceMap(calculateSubjectStats(att));
      if (basic || creds) {
        setUserData({
          name: basic?.name || creds?.name || 'Student',
          rollNo: basic?.rollNo || creds?.rollNo || 'N/A',
          enrollmentNumber: basic?.enrollmentNumber || 'N/A',
          percent_attendance: att?.theory_percentage || 0,
          mentor_name: mentor?.mentor?.split(')')?.[1]?.trim() || 'N/A',
        });
      }

      if (store.DATA_TIMESTAMP) {
        const lastDate = new Date(Number(store.DATA_TIMESTAMP));
        const nowDate = new Date();
        const isSyncedToday =
          lastDate.getDate() === nowDate.getDate() &&
          lastDate.getMonth() === nowDate.getMonth();

        if (isSyncedToday) {
          const tomorrow = new Date(nowDate);
          tomorrow.setDate(nowDate.getDate() + 1);
          setNextSync(`${MONTHS[tomorrow.getMonth()]} ${tomorrow.getDate()}`);
        } else {
          setNextSync('Pending Today');
        }
      }

      if (timetable) setTodaysRemainingClasses(getTodaysRemainingClasses(timetable));
      setNotices(Array.isArray(savedNotices) ? savedNotices.slice(0, 3) : []);

      if (isInitialBoot && (requiresSync || store.LAST_SYNC_DATE !== getTodayDayMonth())) {
        setIsSyncing(true);
      }
    } catch (error) {
      console.error('Error loading Dashboard data:', error);
    }
  }, [navigation, requiresSync]);

  const checkDevMessageAndLicense = useCallback(async (signal) => {
    try {
      const res = await fetch(`${DEV_MESSAGE_URL}?t=${Date.now()}`, { signal });
      const json = await res.json();
      setDevMessage(json);
      const exp = json?.licenseEnd ? new Date(json.licenseEnd).getTime() : NaN;
      setIsLicenseExpired(!isNaN(exp) && Date.now() > exp);
    } catch (err) {
      if (err.name !== 'AbortError') console.log('Dev Message Fetch Error:', err);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadDashboardState({ isInitialBoot: true });
    checkDevMessageAndLicense(controller.signal);

    Promise.all([
      fetchJsonWithCache(FOOTER_JSON_URL, 'FOOTER_LINK', controller.signal),
      fetchJsonWithCache(CREDITS_JSON_URL, 'CREDITS_DATA', controller.signal),
    ]).then(([footer, credits]) => {
      if (footer) setFooterLinks(footer);
      if (credits) setCreditsData(credits);
    });

    return () => controller.abort();
  }, [loadDashboardState, checkDevMessageAndLicense]);

  useEffect(() => {
    if (requiresSync) setIsSyncing(true);
  }, [requiresSync]);

  const handleSyncProgress = useCallback(
    async (msg) => {
      console.log('Background Sync Progress:', msg);
      await loadDashboardState();
    },
    [loadDashboardState]
  );

  const handleSyncCompletion = useCallback(async (status) => {
    if (status === 'DONE') {
      await AsyncStorage.multiSet([
        ['DATA_TIMESTAMP', Date.now().toString()],
        ['LAST_SYNC_DATE', getTodayDayMonth()],
      ]);
      await loadDashboardState();
      setIsSyncing(false);
      navigation.setParams({ requiresSync: false });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, [loadDashboardState, navigation]);

  const handleSyncError = useCallback((errorMsg) => {
    setIsSyncing(false);
    console.warn('Background sync failed:', errorMsg);
  }, []);

  const handleLogout = useCallback(() => setShowLogoutModal(true), []);

  const executeLogout = useCallback(async () => {
    try {
      const keysToRemove = [
        'SAVED_NOTICES', 'USER_CREDENTIALS', 'BASIC_DETAILS', 'ATTENDANCE_DATA',
        'FACULTY_DATA', 'MENTOR_DATA', 'LOGIN_TIMESTAMP', 'DATA_TIMESTAMP', 'LAST_SYNC_DATE',
      ];
      if (deleteTimetable) keysToRemove.push('TIMETABLE_DATA');
      await AsyncStorage.multiRemove(keysToRemove);
      setShowLogoutModal(false);
      navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
    } catch (error) {
      console.error('Logout failed:', error);
    }
  }, [deleteTimetable, navigation]);

  const handleCarouselScroll = useCallback((event) => {
    const newIndex = Math.round(event.nativeEvent.contentOffset.x / (CARD_WIDTH + CARD_GAP));
    setActiveCardIndex((prev) => {
      if (prev !== newIndex) {
        Haptics.selectionAsync();
        return newIndex;
      }
      return prev;
    });
  }, []);

  const onRefresh = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setRefreshing(true);
    try {
      await checkDevMessageAndLicense();
      setIsSyncing(true);
      await loadDashboardState();
    } catch (error) {
      console.error('Failed to refresh dashboard:', error);
    } finally {
      setRefreshing(false);
    }
  }, [loadDashboardState, checkDevMessageAndLicense]);

  const isAttendanceLow = Number(userData.percent_attendance) < 67;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.background} />

      {/* THEME MODAL */}
      <Modal visible={showThemeModal} transparent animationType="fade" onRequestClose={() => setShowThemeModal(false)} accessibilityViewIsModal={true}>
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPressOut={() => setShowThemeModal(false)} accessibilityRole="button" accessibilityLabel="Close theme selection">
          <View style={[styles.modalListContainer, { backgroundColor: theme.background, borderColor: theme.separator, width: SCREEN_WIDTH >= 600 ? '70%' : '88%' }]} onStartShouldSetResponder={() => true}>
            <View style={[styles.themeModalHeader, { backgroundColor: theme.card, borderBottomColor: theme.separator }]}>
              <Text style={[styles.modalListHeader, { color: theme.text }]} accessibilityRole="header">
                Select Theme:
              </Text>
              <TouchableOpacity
                onPress={cycleThemeMode}
                style={[styles.modeToggleChip, { backgroundColor: theme.background, borderColor: theme.primary + '40' }]}
                accessibilityRole="button"
                accessibilityLabel={`Appearance mode: ${themeMode || 'System'}. Tap to switch between System, Light, and Dark.`}
              >
                <Ionicons
                  name={themeMode === 'Dark' ? 'moon' : themeMode === 'Light' ? 'sunny' : null}
                  size={15}
                  color={theme.primary}
                />
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>{themeMode || 'System'}</Text>
                <Ionicons name="swap-vertical-outline" size={15} color={theme.primary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={styles.themeGridContainer} showsVerticalScrollIndicator={false}>
              {Object.keys(Colors).map((name, index) => {
                const isSelected = themeName === name;
                const previewPalette = Colors[name]?.[isDark ? 'dark' : 'light'] || Colors.Default.light;
                const cellWidth = THEME_COLUMNS === 3 ? '31.5%' : '48%';

                return (
                  <Animatable.View
                    key={name}
                    animation="fadeInUp"
                    duration={250}
                    delay={index * 30}
                    useNativeDriver
                    style={{ width: cellWidth }}
                  >
                    <TouchableOpacity
                      style={[
                        styles.themeGridCell,
                        {
                          backgroundColor: isSelected ? theme.primary + '18' : theme.card,
                          borderColor: isSelected ? theme.primary : theme.separator,
                          borderWidth: isSelected ? 1 : .5,
                        },
                      ]}
                      onPress={() => setThemeName(name)}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      accessibilityLabel={`${name} theme`}
                    >
                      {/* Live Color Swatch Preview */}
                      <View style={styles.themeSwatchRow} importantForAccessibility="no-hide-descendants">
                        <View style={[styles.swatchCircle, { backgroundColor: previewPalette.primary }]} />
                        <View style={[styles.swatchCircle, { backgroundColor: previewPalette.secondary, borderWidth: 1, borderColor: theme.separator }]} />
                        {isSelected && (
                          <View style={[styles.selectedBadge, { backgroundColor: theme.primary }]}>
                            <Ionicons name="checkmark" size={11} color={theme.card} />
                          </View>
                        )}
                      </View>

                      <Text
                        style={[
                          styles.themeCellTitle,
                          {
                            color: isSelected ? theme.primary : theme.text,
                            fontWeight: isSelected ? '800' : '600',
                          },
                        ]}
                        numberOfLines={1}
                        importantForAccessibility="no"
                      >
                        {name}
                      </Text>
                    </TouchableOpacity>
                  </Animatable.View>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* LOGOUT MODAL */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showLogoutModal}
        onRequestClose={() => setShowLogoutModal(false)}
        statusBarTranslucent={true}
        accessibilityViewIsModal={true}
      >
        <TouchableOpacity
          style={[styles.modalBackdropCenter, { backgroundColor: theme.modalOverlay || 'rgba(0, 0, 0, 0.6)' }]}
          activeOpacity={1}
          onPressOut={() => setShowLogoutModal(false)}
        >
          <View style={[styles.modalContent, { backgroundColor: theme.card }]} onStartShouldSetResponder={() => true}>
            <View style={[styles.modalIconContainer, { backgroundColor: theme.error + '20' }]} importantForAccessibility="no-hide-descendants">
              <Ionicons name="alert" size={36} color={theme.error} />
            </View>
            <Text style={[styles.modalTitle, { color: theme.text }]} accessibilityRole="header">
              Are you sure?
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }}
                onPress={() => setDeleteTimetable(!deleteTimetable)}
                activeOpacity={1}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: deleteTimetable }}
              >
                <CheckBox value={deleteTimetable} onValueChange={setDeleteTimetable} color={deleteTimetable ? theme.primary : undefined} importantForAccessibility="no" />
                <Text style={[styles.modalText, { color: theme.secondary, marginBottom: 0 }]} importantForAccessibility="no">
                  Delete my Timetable
                </Text>
              </TouchableOpacity>
              <View style={[styles.modalActions, { marginTop: 25 }]}>
                <TouchableOpacity style={[styles.modalButtonPrimary, { backgroundColor: theme.error }]} onPress={executeLogout} accessibilityRole="button">
                  <Ionicons name="log-out-outline" size={18} color="#FFF" style={{ marginRight: 6 }} importantForAccessibility="no" />
                  <Text style={[styles.modalButtonPrimaryText, { color: '#FFF' }]}>Logout</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.modalButtonSecondary, { borderColor: theme.primary }]} onPress={() => setShowLogoutModal(false)} accessibilityRole="button">
                  <Text style={[styles.modalButtonSecondaryText, { color: theme.text }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      {isSyncing && savedCredentials && !isLicenseExpired && (
        <ArsdScraper credentials={savedCredentials} onProgress={handleSyncProgress} onFinish={handleSyncCompletion} onError={handleSyncError} />
      )}

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.primary]} tintColor={theme.primary} />}
      >
        {/* Header Section */}
        <View style={styles.header}>
          <View style={{ flex: 1 }} accessible={true} accessibilityLabel={`ARSD App. Next data sync is scheduled on ${nextSync}.`}>
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
              importantForAccessibility="no-hide-descendants"
              onPress={() => openSafeUrl(footerLinks.COLLEGE_WEBSITE_URL)}
            >
              <Image style={styles.collegeLogo} source={require('@/assets/images/arsdlogo.png')} />
              <Text style={[styles.appName, { color: isDark ? '#cc8d92' : '#b61b2d' }]} numberOfLines={1}>
                ARSD
              </Text>
              <Ionicons name="open-outline" size={15} color={isDark ? '#cc8d92' : '#b61b2d'} />
              {isSyncing && <ActivityIndicator size="small" color={theme.primary} />}
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4 }} importantForAccessibility="no-hide-descendants">
              <Ionicons name="time-outline" size={12} color={theme.secondary} />
              <Text style={{ fontSize: 12, color: theme.secondary, fontWeight: '500' }}>Next Sync on: {nextSync}</Text>
            </View>
          </View>
          <View style={styles.topIconContainer}>
            <TouchableOpacity onPress={() => setShowThemeModal(true)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Change App Theme">
              <Ionicons name="color-palette" size={25} color={theme.primary} importantForAccessibility="no" />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleLogout} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Logout of application">
              <Ionicons name="log-out-outline" size={25} color={theme.error} importantForAccessibility="no" />
            </TouchableOpacity>
          </View>
        </View>

        {/* DEVS MESSAGE */}
        {devMessage && devMessage.showMessage && (
          <Animatable.View
            animation="fadeInDown"
            duration={600}
            useNativeDriver
            style={[styles.devCard, { backgroundColor: theme.error + '10', borderColor: theme.error + '30' }]}
            accessible={true}
            accessibilityRole="alert"
            accessibilityLabel={`Message from the Devs: ${devMessage.message}`}
          >
            <View style={styles.textContainer} importantForAccessibility="no-hide-descendants">
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                <Ionicons name="megaphone" size={18} color={theme.error} style={{ marginRight: 6 }} />
                <Text style={[styles.devMessageTitle, { color: theme.error, marginBottom: 0 }]}>Message From The Devs</Text>
              </View>
              <Text style={[styles.devMessageDesc, { color: theme.secondary }]}>{devMessage.message}</Text>
            </View>
          </Animatable.View>
        )}

        {/* Dashboard Hero */}
        <View style={[styles.heroContainer, { backgroundColor: theme.primary, borderColor: theme.primary + '50' }]}>
          <TouchableOpacity
            style={styles.heroMainRow}
            onPress={() => navigation.navigate('Details')}
            activeOpacity={0.5}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel={`Student Profile. ${userData.name}, Roll Number ${userData.rollNo}, Enrollment Number ${userData.enrollmentNumber}. Double tap to view full profile.`}
          >
            <View style={styles.heroTextContent} importantForAccessibility="no-hide-descendants">
              <Text style={[styles.heroValue, { color: theme.card }]}>
                {userData.name ? titleCase(userData.name.toLowerCase()) : userData.name} - {userData.rollNo}
              </Text>
              <Text style={[styles.heroLabel, { color: theme.card + 'BB' }]}>{userData.enrollmentNumber}</Text>
            </View>
            <Ionicons name="chevron-forward" size={30} color={theme.card} importantForAccessibility="no" />
          </TouchableOpacity>
          <View style={[styles.heroDivider, { backgroundColor: theme.separator }]} />
          <View style={styles.extraColumn} accessible={true} accessibilityLabel={`Assigned Mentor: ${userData.mentor_name}`}>
            <View style={styles.mentorRow} importantForAccessibility="no-hide-descendants">
              <Ionicons name="person-outline" size={18} color={theme.card} />
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={[styles.mentorLabel, { color: theme.card + 'BB' }]}>Assigned Mentor</Text>
                <Text style={[styles.mentorName, { color: theme.card }]}>
                  {userData.mentor_name ? titleCase(userData.mentor_name.toLowerCase()) : userData.mentor_name}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* ATTENDANCE */}
        <TouchableOpacity
          style={[styles.heroContainer, { backgroundColor: isAttendanceLow ? theme.error + '1A' : theme.success + '20', borderColor: isAttendanceLow ? theme.error : theme.success }]}
          activeOpacity={0.5}
          onPress={() => navigation.navigate('Attendance')}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel={`Overall Theory Attendance is ${userData.percent_attendance} percent. ${isAttendanceLow ? 'Warning: Attendance is below 67 percent.' : ''} Double tap for details.`}
        >
          <View style={styles.heroMainRow} importantForAccessibility="no-hide-descendants">
            <View style={[styles.heroIconBox, { backgroundColor: isAttendanceLow ? theme.error : theme.success }]}>
              <Ionicons name="pie-chart" size={25} color="#FFF" />
            </View>
            <View style={styles.heroTextContent}>
              <Text style={[styles.heroValue, { color: theme.text }]}>{userData.percent_attendance}%</Text>
              <Text style={[styles.heroLabel, { color: theme.secondary }]}>Theory Attendance</Text>
            </View>
            <Ionicons name="chevron-forward" size={30} color={theme.text} />
          </View>
          {isAttendanceLow && (
            <Text style={[styles.warningText, { color: theme.error }]} importantForAccessibility="no">
              - Below 67%.
            </Text>
          )}
        </TouchableOpacity>

        {/* HORIZONTAL SWIPEABLE DECK */}
        {todaysRemainingClasses.length > 0 && (
          <View style={styles.carouselSectionWrapper}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              snapToInterval={CARD_WIDTH + CARD_GAP}
              decelerationRate="fast"
              contentContainerStyle={{ paddingRight: 20 }}
              onScroll={handleCarouselScroll}
              scrollEventThrottle={16}
            >
              {todaysRemainingClasses.map((clsItem, idx) => {
                const isCurrentActive = idx === activeCardIndex;
                const subStat = subjectAttendanceMap[clsItem.subject?.trim().toLowerCase()];
                const hasAttendance = subStat && subStat.percentage !== null;

                return (
                  <TouchableOpacity
                    key={clsItem.slot + idx}
                    onPress={() => navigation.navigate('Timetable')}
                    style={[
                      styles.heroContainer,
                      styles.carouselCardInstance,
                      {
                        width: CARD_WIDTH,
                        marginRight: idx === todaysRemainingClasses.length - 1 ? 0 : CARD_GAP,
                        backgroundColor: theme.card,
                        borderColor: isCurrentActive ? theme.primary : theme.separator,
                      },
                    ]}
                    activeOpacity={0.8}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel={`Upcoming Class: ${clsItem.subject} at ${clsItem.slot}. Room ${clsItem.room || 'Not specified'}. Duration ${clsItem.duration} hours, type ${clsItem.type || 'Regular'}. ${hasAttendance ? `Current attendance is ${subStat.percentage} percent. Tap to open timetable.` : 'Tap to open timetable'}`}
                  >
                    <View style={styles.cardHeaderRow} importantForAccessibility="no-hide-descendants">
                      <View style={[styles.timetablePill, { backgroundColor: theme.background }]}>
                        <Ionicons name="time" size={13} color={theme.primary} style={{ marginRight: 5 }} />
                        <Text style={[styles.timetablePillText, { color: theme.text }]}>{clsItem.slot}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                        {clsItem.label && (
                          <View style={[styles.metaBadge, { backgroundColor: theme.error + '20' }]}>
                            <Ionicons name="alert-circle" size={12} color={theme.error} />
                            <Text style={[styles.metaText, { color: theme.error }]}>{clsItem.label}</Text>
                          </View>
                        )}
                        {hasAttendance && (() => {
                          const isSafe = subStat.percentage >= 67;
                          const badgeColor = isSafe ? theme.success : theme.error;
                          return (
                            <View style={[styles.metaBadge, { backgroundColor: badgeColor + '18' }]}>
                              <Ionicons name={isSafe ? 'checkmark-circle' : 'warning'} size={12} color={badgeColor} />
                              <Text style={[styles.metaText, { color: badgeColor, fontSize: 11, fontWeight: '800' }]}>{subStat.percentage}%</Text>
                            </View>
                          );
                        })()}
                      </View>
                    </View>
                    <Text style={[styles.mainCardSubject, { color: theme.text }]} numberOfLines={2} importantForAccessibility="no-hide-descendants">
                      {clsItem.subject}
                    </Text>
                    <View style={[styles.nextClassMetaRow, { flexWrap: 'wrap' }]} importantForAccessibility="no-hide-descendants">
                      <View style={[styles.metaBadge, { backgroundColor: theme.background + '80' }]}>
                        <Ionicons name="location" size={12} color={theme.secondary} />
                        <Text style={[styles.metaText, { color: theme.secondary }]}>Room {clsItem.room || 'N/A'}</Text>
                      </View>
                      <View style={[styles.metaBadge, { backgroundColor: theme.background + '80' }]}>
                        <Ionicons name="hourglass-outline" size={12} color={theme.secondary} />
                        <Text style={[styles.metaText, { color: theme.secondary }]}>
                          {clsItem.duration} Hr {clsItem.type || ''}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            {todaysRemainingClasses.length > 1 && (
              <View style={styles.paginationIndicatorRow} accessible={true} accessibilityLabel={`Showing class ${activeCardIndex + 1} of ${todaysRemainingClasses.length}`}>
                {todaysRemainingClasses.map((_, dotIdx) => (
                  <View
                    key={'dot-' + dotIdx}
                    style={[styles.pagerDot, { backgroundColor: dotIdx === activeCardIndex ? theme.primary : theme.separator, width: dotIdx === activeCardIndex ? 20 : 6 }]}
                    importantForAccessibility="no"
                  />
                ))}
              </View>
            )}
          </View>
        )}

        {/* Notices Section */}
        <View style={[styles.noticesCard, { backgroundColor: theme.card, borderColor: theme.primary + '30' }]} accessible={true} accessibilityLabel="Recent Notices">
          <View style={styles.noticesHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="megaphone" size={20} color={theme.primary} importantForAccessibility="no" />
              <Text style={[styles.noticesHeaderTitle, { color: theme.primary }]}>Notices</Text>
            </View>
            <TouchableOpacity
              onPress={() => navigation.navigate('Notice')}
              accessibilityRole="button"
              accessibilityLabel="See all notices"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={styles.seeAllButton}
            >
              <Text style={{ color: theme.primary, fontWeight: '700', fontSize: 14 }}>See all</Text>
              <Ionicons name="chevron-forward" size={15} color={theme.primary} />
            </TouchableOpacity>
          </View>

          {notices.length === 0 ? (
            <View style={styles.emptyNoticesBox}>
              <Ionicons name="document-text-outline" size={32} color={theme.secondary} importantForAccessibility="no" />
              <Text style={{ color: theme.secondary, fontSize: 14, marginTop: 6, fontWeight: '500' }}>No recent notices.</Text>
            </View>
          ) : (
            notices.map((notice, idx) => (
              <TouchableOpacity
                key={notice.id || idx}
                onPress={() => openSafeUrl(notice.url)}
                activeOpacity={0.7}
                style={[styles.noticeRow, { borderBottomWidth: idx !== notices.length - 1 ? 1 : 0, borderColor: theme.separator }]}
                accessibilityRole="link"
                accessibilityLabel={`Notice: ${notice.title}. Published on ${notice.date}`}
                accessibilityHint="Double tap to open notice in browser"
              >
                <Text style={[styles.noticeTitle, { color: theme.text }]} numberOfLines={1} ellipsizeMode="tail">
                  {notice.title}
                </Text>
                <View style={[styles.noticeDateBadge, { backgroundColor: theme.primary + '15' }]}>
                  <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '600' }}>{notice.date}</Text>
                </View>
                <Ionicons name="open-outline" size={15} color={theme.secondary} importantForAccessibility="no" />
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* Footer Section */}
        <View style={[styles.footerContainer, { backgroundColor: theme.card }]}>
          <View style={styles.footerGrid}>
            <TouchableOpacity style={styles.footerItem} onPress={() => openSafeUrl(footerLinks.STUDENT_PORTAL_URL)} accessibilityRole="link">
              <Text style={[styles.footerLink, { color: theme.footer }]}>Official Portal</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.footerItem} onPress={() => openSafeUrl(footerLinks.SAMARTH_URL)} accessibilityRole="link">
              <Text style={[styles.footerLink, { color: theme.footer }]}>Samarth eGov</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.footerItem} onPress={() => openSafeUrl(footerLinks.FEES_PORTAL_URL)} accessibilityRole="link">
              <Text style={[styles.footerLink, { color: theme.footer }]}>Fee Payment</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.footerItem} onPress={() => openSafeUrl(footerLinks.FEE_STRUCTURE_URL)} accessibilityRole="link">
              <Text style={[styles.footerLink, { color: theme.footer }]}>Fee Structure</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.footerItem} onPress={() => openSafeUrl(footerLinks.LIBRARY_URL)} accessibilityRole="link">
              <Text style={[styles.footerLink, { color: theme.footer }]}>Library</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.footerItem} onPress={() => openSafeUrl(footerLinks.SOCIETIES_URL)} accessibilityRole="link">
              <Text style={[styles.footerLink, { color: theme.footer }]}>Societies</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.footerItem} onPress={() => openSafeUrl(footerLinks.HANDBOOK_URL)} accessibilityRole="link">
              <Text style={[styles.footerLink, { color: theme.footer }]}>Handbook</Text>
            </TouchableOpacity>
          </View>
          <View style={[styles.footerDivider, { backgroundColor: theme.separator }]} />
          <View style={styles.footerLegal}>
            <TouchableOpacity onPress={() => openLegal('terms')} accessibilityRole="link">
              <Text style={[styles.footerLegalText, { color: theme.footer }]}>Terms & Conditions</Text>
            </TouchableOpacity>
            <Text style={{ color: theme.separator }} importantForAccessibility="no">
              •
            </Text>
            <TouchableOpacity onPress={() => openLegal('privacy')} accessibilityRole="link">
              <Text style={[styles.footerLegalText, { color: theme.footer }]}>Privacy Policy</Text>
            </TouchableOpacity>
          </View>
          <View style={[styles.footerLegal, { marginTop: 15 }]}>
            <TouchableOpacity style={styles.footerItem} onPress={handleFeedback} accessibilityRole="button">
              <Text style={[styles.footerLink, { color: theme.footer }]}>Report an Issue?</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.socialRow}>
            <TouchableOpacity onPress={() => openSafeUrl(footerLinks.FACEBOOK_LINK)} accessibilityRole="link" accessibilityLabel="Facebook">
              <Ionicons name="logo-facebook" size={20} color={theme.primary} importantForAccessibility="no" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => openSafeUrl(footerLinks.INSTAGRAM_LINK)} accessibilityRole="link" accessibilityLabel="Instagram">
              <Ionicons name="logo-instagram" size={20} color={theme.primary} importantForAccessibility="no" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => openSafeUrl(footerLinks.YOUTUBE_LINK)} accessibilityRole="link" accessibilityLabel="YouTube">
              <Ionicons name="logo-youtube" size={20} color={theme.primary} importantForAccessibility="no" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => openSafeUrl(footerLinks.X_LINK)} accessibilityRole="link" accessibilityLabel="X, formerly Twitter">
              <Ionicons name="logo-x" size={20} color={theme.primary} importantForAccessibility="no" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => openSafeUrl(footerLinks.LINKEDIN_LINK)} accessibilityRole="link" accessibilityLabel="LinkedIn">
              <Ionicons name="logo-linkedin" size={20} color={theme.primary} importantForAccessibility="no" />
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.creditsContainer, { backgroundColor: theme.card, borderColor: theme.border || theme.secondary + '25' }]}>
          <View style={styles.creditsHeader}>
            <Text style={[styles.creditsText, { color: isDark ? '#cc8d92' : '#b61b2d' }]}>ArsdSaathi© v{Constants.expoConfig?.version || '2.0'}</Text>
          </View>
          <View style={styles.creditsGrid}>
            {(Array.isArray(creditsData) && creditsData.length > 0
              ? creditsData
              : [{ name: 'Keshav Pal', role: 'Developer', link: footerLinks.KESHAV_URL || 'https://kshavcode.me' }]
            ).map((credit, idx) => (
              <CreditsItem key={`${credit.name}-${idx}`} item={credit} theme={theme} />
            ))}
          </View>
        </View>
      </ScrollView>

      <OfflineBanner />
      <MenuDrawer actions={FAB_ACTIONS} theme={theme} navigation={navigation} />
      <TermsModal
        visible={showTermsModal}
        onClose={() => setShowTermsModal(false)}
        url={footerLinks.TERMS_URL || TERMS_URL}
      />
      <PrivacyModal
        visible={showPrivacyModal}
        onClose={() => setShowPrivacyModal(false)}
        url={footerLinks.PRIVACY_URL || PRIVACY_URL}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 40 },
  modalContent: { width: '90%', borderRadius: 24, padding: 24, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.1, shadowRadius: 20, elevation: 15 },
  modalIconContainer: { width: 70, height: 70, borderRadius: 35, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 22, fontWeight: '800', marginBottom: 10, textAlign: 'center' },
  modalText: { fontSize: 14, textAlign: 'center', lineHeight: 22, marginBottom: 25 },
  modalActions: { width: '100%', alignItems: 'center' },
  modalButtonPrimary: { flexDirection: 'row', width: '100%', paddingVertical: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  modalButtonPrimaryText: { fontSize: 16, fontWeight: '700' },
  modalButtonSecondary: { width: '100%', paddingVertical: 14, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  modalButtonSecondaryText: { fontSize: 15, fontWeight: '600' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' },
  modalBackdropCenter: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 25 },
  topIconContainer: { flexDirection: 'row', gap: 20 },
  appName: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  collegeLogo: { width: 40, height: 40 },
  devCard: { flexDirection: 'row', padding: 16, borderRadius: 20, borderWidth: 1, alignItems: 'flex-start', marginBottom: 25 },
  textContainer: { flex: 1, justifyContent: 'center' },
  devMessageTitle: { fontSize: 16, fontWeight: '700', marginBottom: 6 },
  devMessageDesc: { fontSize: 14, lineHeight: 22, fontWeight: '500' },
  heroContainer: { borderRadius: 10, padding: 15, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 12, marginBottom: 20, borderWidth: 1, overflow: 'hidden' },
  heroMainRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroIconBox: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 16 },
  heroTextContent: { flex: 1, justifyContent: 'center' },
  heroValue: { fontSize: 20, fontWeight: '900', letterSpacing: -1 },
  heroLabel: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5, marginTop: 2 },
  warningText: { fontSize: 12, fontWeight: '600', marginTop: 10, fontStyle: 'italic' },
  heroDivider: { height: 2, width: '100%', marginVertical: 20 },
  mentorRow: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  mentorLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  mentorName: { fontSize: 17, fontWeight: '800' },
  extraColumn: { flexDirection: 'row', justifyContent: 'space-between', width: '100%' },
  carouselSectionWrapper: { marginBottom: 20 },
  carouselCardInstance: { borderRadius: 10, padding: 15, borderWidth: 1.5, marginBottom: 5 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  timetablePill: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 5, borderRadius: 10 },
  timetablePillText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  mainCardSubject: { fontSize: 18, fontWeight: '900', letterSpacing: -0.5, marginBottom: 5 },
  nextClassMetaRow: { flexDirection: 'row', gap: 10 },
  metaBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, gap: 5 },
  metaText: { fontSize: 12, fontWeight: '700' },
  paginationIndicatorRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 14, gap: 6 },
  pagerDot: { height: 6, borderRadius: 3 },
  noticesCard: { marginBottom: 20, borderRadius: 10, borderWidth: 1, overflow: 'hidden', paddingVertical: 10 },
  noticesHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 7, paddingBottom: 8 },
  noticesHeaderTitle: { fontWeight: 'bold', fontSize: 17, letterSpacing: 0.2 },
  seeAllButton: { justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 2 },
  emptyNoticesBox: { padding: 18, alignItems: 'center', justifyContent: 'center' },
  noticeRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 10 },
  noticeTitle: { flex: 1, fontSize: 13, marginRight: 7 },
  noticeDateBadge: { borderRadius: 5, paddingHorizontal: 8, paddingVertical: 2, marginRight: 3 },
  footerContainer: { borderRadius: 24, padding: 20, marginTop: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  footerGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 15 },
  footerItem: { width: '50%', alignItems: 'center' },
  footerLink: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
  footerDivider: { height: 1, width: '100%', marginVertical: 16 },
  footerLegal: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12 },
  footerLegalText: { fontSize: 11, fontWeight: '500' },
  socialRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', marginTop: 20 },
  creditsContainer: { marginTop: 32, marginBottom: 20, paddingVertical: 18, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, alignItems: 'center', gap: 12 },
  creditsHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  creditsText: { fontSize: 14, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  creditsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, width: '100%' },
  contributorChipWrapper: { minWidth: 120, maxWidth: '100%' },
  contributorChip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1 },
  contributorInfo: { flex: 1, flexDirection: 'column', gap: 3, marginRight: 4 },
  contributorName: { fontSize: 13, fontWeight: '700' },
  roleBadge: { alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, marginTop: 5 },
  roleText: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  linkIcon: { marginLeft: 4, flexShrink: 0 },
  modalListContainer: { width: '100%', borderRadius: 16, borderWidth: 1, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, elevation: 10 },
  modalListHeader: { fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase', padding: 16 },
  themeModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    paddingHorizontal: 10
  },
  modeToggleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  themeGridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    padding: 10,
    rowGap: 10,
  },
  themeGridCell: {
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    justifyContent: 'space-between',
    gap: 8,
  },
  themeSwatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  swatchCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  selectedBadge: {
    marginLeft: 'auto',
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeCellTitle: {
    fontSize: 13,
    letterSpacing: -0.2,
  },
});
