import EmailModal from '@/components/EmailModal';
import MenuDrawer from '@/components/MenuDrawer';
import OfflineBanner from '@/components/NoInternet';
import PrivacyModal from '@/components/PrivacyModal';
import TermsModal from '@/components/TermsModal';
import { CREDITS_JSON_URL, DEV_MESSAGE_URL, FOOTER_JSON_URL, PRIVACY_URL, TERMS_URL } from '@/constants/links';
import { Colors } from '@/constants/themeStyle';
import { useTheme } from '@/hooks/useTheme';
import { syncArsdPortal } from '@/services/ArsdScraper';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import CheckBox from 'expo-checkbox';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Dimensions, Image, Modal, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Animatable from 'react-native-animatable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { titleCase } from 'title-case';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = SCREEN_WIDTH * 0.62;
const CARD_GAP = 14;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const FAB_ACTIONS = [
  { text: 'Timetable', position: 2, icon: 'calendar', navigate: 'Timetable' },
  { text: 'Scholarships', position: 5, icon: 'medal', navigate: 'Scholarship' },
  { text: "What's New", position: 6, icon: 'build', navigate: 'Whatsnew' },
  { text: 'Ask ArsdSaathi', position: 7, icon: 'help-circle', navigate: 'Faq' },
  { text: 'HelpDesk', position: 8, icon: 'call', navigate: 'Helpdesk' },
];

const FOOTER_LINKS = [
  ['Official Portal', 'STUDENT_PORTAL_URL'],
  ['Samarth eGov', 'SAMARTH_URL'],
  ['Fee Payment', 'FEES_PORTAL_URL'],
  ['Fee Structure', 'FEE_STRUCTURE_URL'],
  ['Library', 'LIBRARY_URL'],
  ['Societies', 'SOCIETIES_URL'],
  ['Handbook', 'HANDBOOK_URL'],
];

const SOCIAL_LINKS = [
  ['logo-facebook', 'FACEBOOK_LINK', 'Facebook'],
  ['logo-instagram', 'INSTAGRAM_LINK', 'Instagram'],
  ['logo-youtube', 'YOUTUBE_LINK', 'YouTube'],
  ['logo-x', 'X_LINK', 'X, formerly Twitter'],
  ['logo-linkedin', 'LINKEDIN_LINK', 'LinkedIn'],
];

const isAbortErr = (err, signal) =>
  Boolean(signal?.aborted || err?.name === 'AbortError' || /cancel|abort/i.test(err?.message || ''));

const getTodayDayMonth = () => {
  const d = new Date();
  return `${d.getDate()}-${d.getMonth() + 1}`;
};

const calculateSubjectStats = (att) => {
  if (!att) return {};
  const sumRows = (rows = []) =>
    rows.reduce(
      (acc, r) => {
        const a = parseInt(r['Final Lect. Attended'] || r['LECT_ATTD'] || r['Lecture Attended'] || 0, 10);
        const h = parseInt(r['Final Lect. Held'] || r['LECT_HELD'] || r['Lecture Delivered'] || 0, 10);
        if (!isNaN(a)) acc.a += a;
        if (!isNaN(h)) acc.h += h;
        return acc;
      },
      { a: 0, h: 0 }
    );

  const subMap = {};
  new Set([...Object.keys(att.theory || {}), ...Object.keys(att.practical || {})]).forEach((sub) => {
    const th = sumRows(att.theory?.[sub]);
    const pr = sumRows(att.practical?.[sub]);
    const totalAtt = th.a + pr.a;
    const totalHeld = th.h + pr.h;
    subMap[sub.trim().toLowerCase()] = {
      percentage: totalHeld > 0 ? Number(((totalAtt / totalHeld) * 100).toFixed(1)) : null,
      totalAtt,
      totalHeld,
    };
  });
  return subMap;
};

const parseTimeToMinutes = (timeStr = '') => {
  const [time = '0:0', modifier] = timeStr.split(' ');
  let [hours, minutes] = time.split(':').map(Number);
  if (hours === 12) hours = 0;
  if (modifier === 'PM') hours += 12;
  return hours * 60 + minutes;
};

const getTodaysRemainingClasses = (timetable) => {
  const now = new Date();
  const day = now.getDay();
  if (!timetable || day === 0) return [];
  const mins = now.getHours() * 60 + now.getMinutes();
  return [...(timetable[day - 1] || [])]
    .sort((a, b) => parseTimeToMinutes(a.slot) - parseTimeToMinutes(b.slot))
    .filter((cls) => parseTimeToMinutes(cls.slot) > mins - 10);
};

const fetchJsonWithCache = async (url, cacheKey, signal, timeoutMs = 5000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);

  try {
    const res = await fetch(`${url}?t=${Date.now()}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    await AsyncStorage.setItem(cacheKey, JSON.stringify(json));
    return json;
  } catch (err) {
    if (isAbortErr(err, signal)) return null;
    const cached = await AsyncStorage.getItem(cacheKey);
    return cached ? JSON.parse(cached) : null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
};

const openSafeUrl = (url) => {
  if (!url) return;
  let formatted = url.trim().replace(/^(https?):(?!\/\/)/i, '$1://');
  if (!/^https?:\/\//i.test(formatted)) formatted = `https://${formatted}`;
  Linking.openURL(formatted).catch((err) => console.log('Failed to open URL:', err));
};

const CreditsItem = ({ item, theme }) => {
  if (!item?.name) return null;
  return (
    <View
      style={styles.contributorChipWrapper}
      accessible
      accessibilityRole={item.link ? 'link' : 'text'}
      accessibilityLabel={`${item.name}, ${item.role || 'Contributor'}`}
    >
      <TouchableOpacity
        onPress={() => openSafeUrl(item.link)}
        disabled={!item.link}
        activeOpacity={0.5}
        style={[styles.contributorChip, { backgroundColor: `${theme.background}80`, borderColor: `${theme.primary}30` }]}
      >
        <View style={styles.contributorInfo} importantForAccessibility="no-hide-descendants">
          <Text style={[styles.contributorName, { color: theme.text }]} numberOfLines={1}>{item.name}</Text>
          {item.role ? (
            <View style={[styles.roleBadge, { backgroundColor: `${theme.primary}15` }]}>
              <Text style={[styles.roleText, { color: theme.primary }]} numberOfLines={1}>{item.role}</Text>
            </View>
          ) : null}
        </View>
        {item.link ? <Ionicons name="open-outline" size={17} color={theme.primary} style={styles.linkIcon} importantForAccessibility="no" /> : null}
      </TouchableOpacity>
    </View>
  );
};

export default function HomeTab({ route = {}, navigation }) {
  const { theme, themeName, setThemeName, themeMode, cycleThemeMode, isDark } = useTheme();
  const requiresSync = Boolean(route?.params?.requiresSync);

  const [modal, setModal] = useState(null); // 'terms' | 'privacy' | 'email' | 'logout' | 'theme' | null
  const [userData, setUserData] = useState({ name: 'Loading...', rollNo: '...', enrollmentNumber: '...', percent_attendance: 0, mentor_name: 'N/A' });
  const [savedCredentials, setSavedCredentials] = useState(null);
  const [devMessage, setDevMessage] = useState(null);
  const [isSyncing, setIsSyncing] = useState(requiresSync);
  const [nextSync, setNextSync] = useState('Never');
  const [refreshing, setRefreshing] = useState(false);
  const [todaysClasses, setTodaysClasses] = useState([]);
  const [subjectMap, setSubjectMap] = useState({});
  const [activeCardIndex, setActiveCardIndex] = useState(0);
  const [deleteTimetable, setDeleteTimetable] = useState(false);
  const [isLicenseExpired, setIsLicenseExpired] = useState(false);
  const [footerLinks, setFooterLinks] = useState({});
  const [creditsData, setCreditsData] = useState([]);
  const [notices, setNotices] = useState([]);
  const syncInFlightRef = useRef(false);

  const loadDashboardState = useCallback(async ({ isInitialBoot = false } = {}) => {
    try {
      const pairs = await AsyncStorage.multiGet([
        'BASIC_DETAILS', 'USER_CREDENTIALS', 'ATTENDANCE_DATA', 'MENTOR_DATA',
        'DATA_TIMESTAMP', 'TIMETABLE_DATA', 'SAVED_NOTICES', 'LAST_SYNC_DATE',
      ]);
      const store = Object.fromEntries(pairs);
      const parse = (k) => (store[k] ? JSON.parse(store[k]) : null);

      const att = parse('ATTENDANCE_DATA');
      if (isInitialBoot && att && !att.theory) {
        await AsyncStorage.multiRemove(['USER_CREDENTIALS', 'BASIC_DETAILS', 'ATTENDANCE_DATA', 'FACULTY_DATA', 'MENTOR_DATA', 'DATA_TIMESTAMP', 'LAST_SYNC_DATE']);
        Alert.alert('App Updated 🚀', "We've upgraded how attendance is tracked. Please log in again to sync your new data.", [
          { text: 'OK', onPress: () => navigation?.reset?.({ index: 0, routes: [{ name: 'Login' }] }) },
        ]);
        return;
      }

      const basic = parse('BASIC_DETAILS');
      const creds = parse('USER_CREDENTIALS');
      const mentor = parse('MENTOR_DATA');
      const timetable = parse('TIMETABLE_DATA');
      const savedNotices = parse('SAVED_NOTICES');

      if (creds) setSavedCredentials(creds);
      if (att) setSubjectMap(calculateSubjectStats(att));
      if (basic || creds) {
        setUserData({
          name: basic?.name || creds?.name || 'Student',
          rollNo: basic?.rollNo || creds?.rollNo || 'N/A',
          enrollmentNumber: basic?.enrollmentNumber || 'N/A',
          percent_attendance: att?.theory_percentage || 0,
          mentor_name: mentor?.mentor?.split(')')?.[1]?.trim() || 'N/A',
        });
      }

      let isSyncedToday = false;
      if (store.DATA_TIMESTAMP) {
        const last = new Date(Number(store.DATA_TIMESTAMP));
        const now = new Date();
        isSyncedToday = last.toDateString() === now.toDateString();
        if (isSyncedToday) {
          const tmrw = new Date(now);
          tmrw.setDate(now.getDate() + 1);
          setNextSync(`${MONTHS[tmrw.getMonth()]} ${tmrw.getDate()}`);
        } else {
          setNextSync('Pending Today');
        }
      }

      if (timetable) setTodaysClasses(getTodaysRemainingClasses(timetable));
      setNotices(Array.isArray(savedNotices) ? savedNotices.slice(0, 3) : []);

      if (isInitialBoot && (requiresSync || (!isSyncedToday && store.LAST_SYNC_DATE !== getTodayDayMonth()))) {
        setIsSyncing(true);
      }
    } catch (error) {
      console.error('Error loading Dashboard data:', error);
    }
  }, [navigation, requiresSync]);

  const runBackgroundSync = useCallback(async (credsOverride = null) => {
    if (syncInFlightRef.current || isLicenseExpired) return;
    let activeCreds = credsOverride || savedCredentials;
    if (!activeCreds) {
      const raw = await AsyncStorage.getItem('USER_CREDENTIALS');
      activeCreds = raw ? JSON.parse(raw) : null;
      if (activeCreds) setSavedCredentials(activeCreds);
    }
    if (!activeCreds) return setIsSyncing(false);

    syncInFlightRef.current = true;
    setIsSyncing(true);
    try {
      await syncArsdPortal({ credentials: activeCreds });
      await AsyncStorage.multiSet([['DATA_TIMESTAMP', String(Date.now())], ['LAST_SYNC_DATE', getTodayDayMonth()]]);
      await loadDashboardState();
      navigation?.setParams?.({ requiresSync: false });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      console.warn('Background sync failed:', err?.message || err);
    } finally {
      syncInFlightRef.current = false;
      setIsSyncing(false);
    }
  }, [isLicenseExpired, savedCredentials, loadDashboardState, navigation]);

  const checkDevMessageAndLicense = useCallback(async (signal) => {
    try {
      const res = await fetch(`${DEV_MESSAGE_URL}?t=${Date.now()}`, { signal });
      const json = await res.json();
      setDevMessage(json);
      const exp = json?.licenseEnd ? new Date(json.licenseEnd).getTime() : NaN;
      setIsLicenseExpired(!isNaN(exp) && Date.now() > exp);
    } catch (err) {
      if (!isAbortErr(err, signal)) console.log('Dev Message Fetch Error:', err);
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

  useEffect(() => {
    if (isSyncing && savedCredentials && !isLicenseExpired) runBackgroundSync(savedCredentials);
  }, [isSyncing, savedCredentials, isLicenseExpired, runBackgroundSync]);

  const executeLogout = useCallback(async () => {
    try {
      const keys = ['SAVED_NOTICES', 'USER_CREDENTIALS', 'BASIC_DETAILS', 'ATTENDANCE_DATA', 'FACULTY_DATA', 'MENTOR_DATA', 'LOGIN_TIMESTAMP', 'DATA_TIMESTAMP', 'LAST_SYNC_DATE'];
      if (deleteTimetable) keys.push('TIMETABLE_DATA');
      await AsyncStorage.multiRemove(keys);
      setModal(null);
      navigation?.reset?.({ index: 0, routes: [{ name: 'Login' }] });
    } catch (error) {
      console.error('Logout failed:', error);
    }
  }, [deleteTimetable, navigation]);

  const handleCarouselScroll = useCallback((e) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / (CARD_WIDTH + CARD_GAP));
    setActiveCardIndex((prev) => {
      if (prev !== idx) Haptics.selectionAsync();
      return idx;
    });
  }, []);

  const onRefresh = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setRefreshing(true);
    try {
      await Promise.all([checkDevMessageAndLicense(), runBackgroundSync()]);
    } finally {
      setRefreshing(false);
    }
  }, [checkDevMessageAndLicense, runBackgroundSync]);

  const isAttendanceLow = Number(userData.percent_attendance) < 67;
  const brandColor = isDark ? '#cc8d92' : '#b61b2d';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.background} />

      {/* THEME MODAL */}
      <Modal visible={modal === 'theme'} transparent animationType="fade" onRequestClose={() => setModal(null)} accessibilityViewIsModal>
        <TouchableOpacity style={styles.modalBackdrop} activeOpacity={1} onPressOut={() => setModal(null)} accessibilityRole="button" accessibilityLabel="Close theme selection">
          <View style={[styles.modalListContainer, { backgroundColor: theme.background, borderColor: theme.separator, width: SCREEN_WIDTH >= 600 ? '70%' : '88%' }]} onStartShouldSetResponder={() => true}>
            <View style={[styles.themeModalHeader, { backgroundColor: theme.card, borderBottomColor: theme.separator }]}>
              <Text style={[styles.modalListHeader, { color: theme.text }]} accessibilityRole="header">Select Theme:</Text>
              <TouchableOpacity
                onPress={cycleThemeMode}
                style={[styles.modeToggleChip, { backgroundColor: theme.background, borderColor: `${theme.primary}40` }]}
                accessibilityRole="button"
                accessibilityLabel={`Appearance mode: ${themeMode || 'System'}. Tap to switch between System, Light, and Dark.`}
              >
                <Ionicons name={themeMode === 'Dark' ? 'moon' : themeMode === 'Light' ? 'sunny' : 'contrast-outline'} size={15} color={theme.primary} />
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>{themeMode || 'System'}</Text>
                <Ionicons name="swap-vertical-outline" size={15} color={theme.primary} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={styles.themeGridContainer} showsVerticalScrollIndicator={false}>
              {Object.keys(Colors).map((name, index) => {
                const selected = themeName === name;
                const palette = Colors[name]?.[isDark ? 'dark' : 'light'] || Colors.Default.light;
                return (
                  <Animatable.View key={name} animation="fadeInUp" duration={250} delay={index * 30} useNativeDriver style={{ width: '31.5%' }}>
                    <TouchableOpacity
                      style={[styles.themeGridCell, { backgroundColor: selected ? `${theme.primary}18` : theme.card, borderColor: selected ? theme.primary : theme.separator, borderWidth: selected ? 1 : 0.5 }]}
                      onPress={() => setThemeName(name)}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${name} theme`}
                    >
                      <View style={styles.themeSwatchRow} importantForAccessibility="no-hide-descendants">
                        <View style={[styles.swatchCircle, { backgroundColor: palette.primary }]} />
                        <View style={[styles.swatchCircle, { backgroundColor: palette.secondary }]} />
                      </View>
                      <Text style={[styles.themeCellTitle, { color: selected ? theme.primary : theme.text, fontWeight: selected ? '800' : '600' }]} numberOfLines={1} importantForAccessibility="no">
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
      <Modal animationType="fade" transparent visible={modal === 'logout'} onRequestClose={() => setModal(null)} statusBarTranslucent accessibilityViewIsModal>
        <TouchableOpacity style={[styles.modalBackdropCenter, { backgroundColor: theme.modalOverlay || 'rgba(0,0,0,0.6)' }]} activeOpacity={1} onPressOut={() => setModal(null)}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]} onStartShouldSetResponder={() => true}>
            <View style={[styles.modalIconContainer, { backgroundColor: `${theme.error}20` }]} importantForAccessibility="no-hide-descendants">
              <Ionicons name="alert" size={36} color={theme.error} />
            </View>
            <Text style={[styles.modalTitle, { color: theme.text }]} accessibilityRole="header">Are you sure?</Text>
            <View style={styles.modalActions}>
              <TouchableOpacity style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }} onPress={() => setDeleteTimetable((v) => !v)} activeOpacity={1} accessibilityRole="checkbox" accessibilityState={{ checked: deleteTimetable }}>
                <CheckBox value={deleteTimetable} onValueChange={setDeleteTimetable} color={deleteTimetable ? theme.primary : undefined} importantForAccessibility="no" />
                <Text style={[styles.modalText, { color: theme.secondary, marginBottom: 0 }]} importantForAccessibility="no">Delete my Timetable</Text>
              </TouchableOpacity>
              <View style={[styles.modalActions, { marginTop: 25 }]}>
                <TouchableOpacity style={[styles.modalButtonPrimary, { backgroundColor: theme.error }]} onPress={executeLogout} accessibilityRole="button">
                  <Ionicons name="log-out-outline" size={18} color="#FFF" style={{ marginRight: 6 }} importantForAccessibility="no" />
                  <Text style={styles.modalButtonPrimaryText}>Logout</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.modalButtonSecondary, { borderColor: theme.primary }]} onPress={() => setModal(null)} accessibilityRole="button">
                  <Text style={[styles.modalButtonSecondaryText, { color: theme.text }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[theme.primary]} tintColor={theme.primary} />}
      >
        {/* Header */}
        <View style={styles.header}>
          <View accessible accessibilityLabel={`ARSD App. Next data sync is scheduled on ${nextSync}.`}>
            <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} importantForAccessibility="no-hide-descendants" onPress={() => openSafeUrl(footerLinks.COLLEGE_WEBSITE_URL)}>
              <Image style={styles.collegeLogo} source={require('@/assets/images/arsdlogo.png')} />
              <Text style={[styles.appName, { color: brandColor }]} numberOfLines={1}>ARSD</Text>
              <Ionicons name="open-outline" size={15} color={brandColor} />
              {isSyncing && <ActivityIndicator size="small" color={theme.primary} />}
            </TouchableOpacity>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4, gap: 4 }} importantForAccessibility="no-hide-descendants">
              <Ionicons name="time-outline" size={12} color={theme.secondary} />
              <Text style={{ fontSize: 12, color: theme.secondary, fontWeight: '500' }}>Next Sync on: {nextSync}</Text>
            </View>
          </View>
          <View style={styles.topIconContainer}>
            <TouchableOpacity onPress={() => setModal('theme')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Change App Theme">
              <Ionicons name="color-palette" size={25} color={theme.primary} importantForAccessibility="no" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setModal('logout')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Logout of application">
              <Ionicons name="log-out-outline" size={25} color={theme.error} importantForAccessibility="no" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Dev Message */}
        {devMessage?.showMessage && (
          <Animatable.View
            animation="fadeInDown"
            duration={600}
            useNativeDriver
            style={[styles.devCard, { backgroundColor: `${theme.error}10`, borderColor: `${theme.error}30` }]}
            accessible
            accessibilityRole="alert"
            accessibilityLabel={`Message from the Devs: ${devMessage.message}`}
          >
            <View style={styles.textContainer} importantForAccessibility="no-hide-descendants">
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                <Ionicons name="megaphone" size={18} color={theme.error} style={{ marginRight: 6 }} />
                <Text style={[styles.devMessageTitle, { color: theme.error }]}>Message From The Devs</Text>
              </View>
              <Text style={[styles.devMessageDesc, { color: theme.secondary }]}>{devMessage.message}</Text>
            </View>
          </Animatable.View>
        )}

        {/* Profile & Mentor Hero */}
        <View style={[styles.heroContainer, { backgroundColor: theme.primary, borderColor: `${theme.primary}50` }]}>
          <TouchableOpacity
            style={styles.heroMainRow}
            onPress={() => navigation?.navigate('Details')}
            activeOpacity={0.5}
            accessible
            accessibilityRole="button"
            accessibilityLabel={`Student Profile. ${userData.name}, Roll Number ${userData.rollNo}, Enrollment Number ${userData.enrollmentNumber}. Double tap to view full profile.`}
          >
            <View style={styles.heroTextContent} importantForAccessibility="no-hide-descendants">
              <Text style={[styles.heroValue, { color: theme.card }]}>
                {userData.name ? titleCase(userData.name.toLowerCase()) : userData.name} - {userData.rollNo}
              </Text>
              <Text style={[styles.heroLabel, { color: `${theme.card}BB` }]}>{userData.enrollmentNumber}</Text>
            </View>
            <Ionicons name="chevron-forward" size={30} color={theme.card} importantForAccessibility="no" />
          </TouchableOpacity>
          <View style={[styles.heroDivider, { backgroundColor: theme.separator }]} />
          <View style={styles.mentorRow} accessible accessibilityLabel={`Assigned Mentor: ${userData.mentor_name}`}>
            <Ionicons name="person-outline" size={18} color={theme.card} importantForAccessibility="no" />
            <View style={{ marginLeft: 12, flex: 1 }} importantForAccessibility="no-hide-descendants">
              <Text style={[styles.mentorLabel, { color: `${theme.card}BB` }]}>Assigned Mentor</Text>
              <Text style={[styles.mentorName, { color: theme.card }]}>
                {userData.mentor_name ? titleCase(userData.mentor_name.toLowerCase()) : userData.mentor_name}
              </Text>
            </View>
          </View>
        </View>

        {/* Attendance Card */}
        <TouchableOpacity
          style={[styles.heroContainer, { backgroundColor: isAttendanceLow ? `${theme.error}1A` : `${theme.success}20`, borderColor: isAttendanceLow ? theme.error : theme.success }]}
          activeOpacity={0.5}
          onPress={() => navigation?.navigate('Attendance')}
          accessible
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
          {isAttendanceLow && <Text style={[styles.warningText, { color: theme.error }]} importantForAccessibility="no">- Below 67%.</Text>}
        </TouchableOpacity>

        {/* Upcoming Classes Deck */}
        {todaysClasses.length > 0 && (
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
              {todaysClasses.map((cls, idx) => {
                const stat = subjectMap[cls.subject?.trim().toLowerCase()];
                const hasAtt = stat && stat.percentage !== null;
                const safe = hasAtt && stat.percentage >= 67;
                const badgeColor = safe ? theme.success : theme.error;

                return (
                  <TouchableOpacity
                    key={cls.slot + idx}
                    onPress={() => navigation?.navigate('Timetable')}
                    style={[
                      styles.heroContainer,
                      styles.carouselCardInstance,
                      {
                        width: CARD_WIDTH,
                        marginRight: idx === todaysClasses.length - 1 ? 0 : CARD_GAP,
                        backgroundColor: theme.card,
                        borderColor: idx === activeCardIndex ? theme.primary : theme.separator,
                      },
                    ]}
                    activeOpacity={0.8}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={`Upcoming Class: ${cls.subject} at ${cls.slot}. Room ${cls.room || 'Not specified'}. Duration ${cls.duration} hours, type ${cls.type || 'Regular'}. ${hasAtt ? `Current attendance is ${stat.percentage} percent.` : ''} Tap to open timetable.`}
                  >
                    <View style={styles.cardHeaderRow} importantForAccessibility="no-hide-descendants">
                      <View style={[styles.timetablePill, { backgroundColor: theme.background }]}>
                        <Ionicons name="time" size={13} color={theme.primary} style={{ marginRight: 5 }} />
                        <Text style={[styles.timetablePillText, { color: theme.text }]}>{cls.slot}</Text>
                      </View>
                      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                        {cls.label && (
                          <View style={[styles.metaBadge, { backgroundColor: `${theme.error}20` }]}>
                            <Ionicons name="alert-circle" size={12} color={theme.error} />
                            <Text style={[styles.metaText, { color: theme.error }]}>{cls.label}</Text>
                          </View>
                        )}
                        {hasAtt && (
                          <View style={[styles.metaBadge, { backgroundColor: `${badgeColor}18` }]}>
                            <Ionicons name={safe ? 'checkmark-circle' : 'warning'} size={12} color={badgeColor} />
                            <Text style={[styles.metaText, { color: badgeColor, fontSize: 11, fontWeight: '800' }]}>{stat.percentage}%</Text>
                          </View>
                        )}
                      </View>
                    </View>
                    <Text style={[styles.mainCardSubject, { color: theme.text }]} numberOfLines={2} importantForAccessibility="no-hide-descendants">{cls.subject}</Text>
                    <View style={styles.nextClassMetaRow} importantForAccessibility="no-hide-descendants">
                      <View style={[styles.metaBadge, { backgroundColor: `${theme.background}80` }]}>
                        <Ionicons name="location" size={12} color={theme.secondary} />
                        <Text style={[styles.metaText, { color: theme.secondary }]}>Room {cls.room || 'N/A'}</Text>
                      </View>
                      <View style={[styles.metaBadge, { backgroundColor: `${theme.background}80` }]}>
                        <Ionicons name="hourglass-outline" size={12} color={theme.secondary} />
                        <Text style={[styles.metaText, { color: theme.secondary }]}>{cls.duration} Hr {cls.type || ''}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            {todaysClasses.length > 1 && (
              <View style={styles.paginationIndicatorRow} accessible accessibilityLabel={`Showing class ${activeCardIndex + 1} of ${todaysClasses.length}`}>
                {todaysClasses.map((_, idx) => (
                  <View key={idx} style={[styles.pagerDot, { backgroundColor: idx === activeCardIndex ? theme.primary : theme.separator, width: idx === activeCardIndex ? 20 : 6 }]} importantForAccessibility="no" />
                ))}
              </View>
            )}
          </View>
        )}

        {/* Notice Board */}
        <View style={[styles.noticesCard, { backgroundColor: theme.card, borderColor: `${theme.primary}30` }]} accessible accessibilityLabel="Recent Notices">
          <View style={styles.noticesHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="megaphone" size={20} color={theme.primary} importantForAccessibility="no" />
              <Text style={[styles.noticesHeaderTitle, { color: theme.primary }]}>Notice Board</Text>
            </View>
            <TouchableOpacity onPress={() => navigation?.navigate('Notice')} accessibilityRole="button" accessibilityLabel="See all notices" hitSlop={10} style={styles.seeAllButton}>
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
            notices.map((n, idx) => (
              <TouchableOpacity
                key={n.id || idx}
                onPress={() => openSafeUrl(n.url)}
                activeOpacity={0.7}
                style={[styles.noticeRow, { borderBottomWidth: idx !== notices.length - 1 ? 1 : 0, borderColor: theme.separator }]}
                accessibilityRole="link"
                accessibilityLabel={`Notice: ${n.title}. Published on ${n.date}`}
              >
                <Text style={[styles.noticeTitle, { color: theme.text }]} numberOfLines={1}>{n.title}</Text>
                <View style={[styles.noticeDateBadge, { backgroundColor: `${theme.primary}15` }]}>
                  <Text style={{ color: theme.primary, fontSize: 11, fontWeight: '600' }}>{n.date}</Text>
                </View>
                <Ionicons name="open-outline" size={15} color={theme.secondary} importantForAccessibility="no" />
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* Footer */}
        <View style={[styles.footerContainer, { backgroundColor: theme.card }]}>
          <View style={styles.footerGrid}>
            {FOOTER_LINKS.map(([label, key]) => (
              <TouchableOpacity key={key} style={styles.footerItem} onPress={() => openSafeUrl(footerLinks[key])} accessibilityRole="link">
                <Text style={[styles.footerLink, { color: theme.footer }]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={[styles.footerDivider, { backgroundColor: theme.separator }]} />
          <View style={styles.footerLegal}>
            <TouchableOpacity onPress={() => setModal('terms')} accessibilityRole="link">
              <Text style={[styles.footerLegalText, { color: theme.footer }]}>Terms & Conditions</Text>
            </TouchableOpacity>
            <Text style={{ color: theme.separator }} importantForAccessibility="no">•</Text>
            <TouchableOpacity onPress={() => setModal('privacy')} accessibilityRole="link">
              <Text style={[styles.footerLegalText, { color: theme.footer }]}>Privacy Policy</Text>
            </TouchableOpacity>
          </View>
          <View style={[styles.footerLegal, { marginTop: 15 }]}>
            <TouchableOpacity style={styles.footerItem} onPress={() => setModal('email')} accessibilityRole="button">
              <Text style={[styles.footerLink, { color: theme.footer }]}>Report an Issue?</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.socialRow}>
            {SOCIAL_LINKS.map(([icon, key, label]) => (
              <TouchableOpacity key={key} onPress={() => openSafeUrl(footerLinks[key])} accessibilityRole="link" accessibilityLabel={label}>
                <Ionicons name={icon} size={20} color={theme.primary} importantForAccessibility="no" />
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Credits */}
        <View style={[styles.creditsContainer, { backgroundColor: theme.card, borderColor: theme.border || `${theme.secondary}25` }]}>
          <Text style={[styles.creditsText, { color: brandColor }]}>ArsdSaathi© v{Constants.expoConfig?.version || '2.0'}</Text>
          <View style={styles.creditsGrid}>
            {(Array.isArray(creditsData) && creditsData.length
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
      <TermsModal visible={modal === 'terms'} onClose={() => setModal(null)} url={footerLinks.TERMS_URL || TERMS_URL} />
      <PrivacyModal visible={modal === 'privacy'} onClose={() => setModal(null)} url={footerLinks.PRIVACY_URL || PRIVACY_URL} />
      <EmailModal visible={modal === 'email'} onClose={() => setModal(null)} />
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
  modalButtonPrimaryText: { fontSize: 16, fontWeight: '700', color: '#FFF' },
  modalButtonSecondary: { width: '100%', paddingVertical: 14, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  modalButtonSecondaryText: { fontSize: 15, fontWeight: '600' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' },
  modalBackdropCenter: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 25 },
  topIconContainer: { flexDirection: 'row', gap: 20 },
  appName: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  collegeLogo: { width: 40, height: 40 },
  devCard: { flexDirection: 'row', padding: 16, borderRadius: 20, borderWidth: 1, marginBottom: 25 },
  textContainer: { flex: 1 },
  devMessageTitle: { fontSize: 16, fontWeight: '700' },
  devMessageDesc: { fontSize: 14, lineHeight: 22, fontWeight: '500' },
  heroContainer: { borderRadius: 10, padding: 15, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 12, marginBottom: 20, borderWidth: 1, overflow: 'hidden' },
  heroMainRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroIconBox: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 16 },
  heroTextContent: { flex: 1 },
  heroValue: { fontSize: 20, fontWeight: '900', letterSpacing: -1 },
  heroLabel: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5, marginTop: 2 },
  warningText: { fontSize: 12, fontWeight: '600', marginTop: 10, fontStyle: 'italic' },
  heroDivider: { height: 2, width: '100%', marginVertical: 20 },
  mentorRow: { flexDirection: 'row', alignItems: 'center', width: '100%' },
  mentorLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  mentorName: { fontSize: 17, fontWeight: '800' },
  carouselSectionWrapper: { marginBottom: 20 },
  carouselCardInstance: { borderRadius: 10, padding: 15, borderWidth: 1.5, marginBottom: 5 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  timetablePill: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 5, borderRadius: 10 },
  timetablePillText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  mainCardSubject: { fontSize: 18, fontWeight: '900', letterSpacing: -0.5, marginBottom: 5 },
  nextClassMetaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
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
  creditsText: { fontSize: 14, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  creditsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, width: '100%' },
  contributorChipWrapper: { width: '48.5%', minWidth: 120, maxWidth: '100%' },
  contributorChip: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1 },
  contributorInfo: { flex: 1, gap: 3, marginRight: 4 },
  contributorName: { fontSize: 13, fontWeight: '700' },
  roleBadge: { alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, marginTop: 5 },
  roleText: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.5 },
  linkIcon: { marginLeft: 4, flexShrink: 0 },
  modalListContainer: { borderRadius: 16, borderWidth: 1, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, elevation: 10 },
  modalListHeader: { fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase', padding: 16 },
  themeModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, paddingHorizontal: 10 },
  modeToggleChip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  themeGridContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', padding: 10, rowGap: 10 },
  themeGridCell: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 12, justifyContent: 'space-between', gap: 8 },
  themeSwatchRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatchCircle: { width: 16, height: 16, borderRadius: 8 },
  themeCellTitle: { fontSize: 13, letterSpacing: -0.2 },
});
