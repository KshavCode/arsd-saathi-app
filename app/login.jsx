import OfflineBanner from '@/components/NoInternet';
import PrivacyModal from '@/components/PrivacyModal';
import TermsModal from '@/components/TermsModal';
import EmailModal from '@/components/EmailModal';
import { CREDITS_JSON_URL, DEV_MESSAGE_URL, FOOTER_JSON_URL, GENERATE_PASSWORD_URL, HELP_EMAIL, PRIVACY_URL, TERMS_URL } from '@/constants/links';
import { useTheme } from '@/hooks/useTheme';
import ArsdScraper from '@/services/ArsdScraper';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Image, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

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

export default function Login({ navigation }) {
  const { theme, isDark } = useTheme();
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const openLegal = (section) => {
    if (section === 'terms') setShowTermsModal(true);
    else setShowPrivacyModal(true);
  };
  const [roll, setRoll] = useState('');
  const [fullName, setFullName] = useState('');
  const [passw, setPassw] = useState('');
  const [focusedField, setFocusedField] = useState(null);
  const [consentGiven, setConsentGiven] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [devMessage, setDevMessage] = useState(null);
  const [isOffline, setIsOffline] = useState(false);
  const [footerLinks, setFooterLinks] = useState({});
  const [showPassword, setShowPassword] = useState(true);
  const [creditsData, setCreditsData] = useState([]);

  const nameInputRef = useRef(null);
  const passInputRef = useRef(null);
  const verificationTimeoutRef = useRef(null);
  const loginHandledRef = useRef(false);

  const isReadyToSync = roll.trim().length > 0 && fullName.trim().length > 0 && passw.length > 0 && consentGiven && !isVerifying;

  const handleLogin = async () => {
    Keyboard.dismiss();

    if (!roll.trim() || !fullName.trim() || !passw) {
      return Toast.show({
        position: 'top',
        topOffset: 50,
        type: 'success',
        text1: 'Missing Fields!',
        text2: 'Please fill in all details.',
        props: {
          borderColor: theme.error,
          bg: theme.card,
          text1Color: theme.error,
          text2Color: theme.secondary,
        },
      });
    }
    if (isOffline) {
      Alert.alert('No Internet Connection', 'Please check your network settings and try again.');
      return;
    }
    const netState = await NetInfo.fetch();
    if (!netState.isConnected) {
      setIsOffline(true);
      Alert.alert('No Internet Connection', 'Please check your network settings and try again.');
      return;
    }

    loginHandledRef.current = false;
    setProgressMsg('Connecting to ARSD Portal...');
    setIsVerifying(true);
    AccessibilityInfo.announceForAccessibility('Connecting to ARSD Portal');

    if (verificationTimeoutRef.current) clearTimeout(verificationTimeoutRef.current);
    verificationTimeoutRef.current = setTimeout(() => {
      if (!loginHandledRef.current) {
        setIsVerifying(false);
        Alert.alert('Connection Timeout', 'The portal is taking too long to respond. Please check your internet connection or try again.');
      }
    }, 25000);
  };

  const handleLoginSuccess = async () => {
    if (loginHandledRef.current) return;
    loginHandledRef.current = true;
    if (verificationTimeoutRef.current) clearTimeout(verificationTimeoutRef.current);

    setProgressMsg('Login Verified! Opening Dashboard...');
    const now = Date.now().toString();
    const credentials = { name: fullName.trim(), rollNo: roll.trim(), passw: passw };

    await AsyncStorage.multiSet([
      ['USER_CREDENTIALS', JSON.stringify(credentials)],
      ['LOGIN_TIMESTAMP', now],
      ['DATA_TIMESTAMP', now],
    ]);

    setIsVerifying(false);
    navigation.reset({ index: 0, routes: [{ name: 'Home', params: { requiresSync: true } }] });
  };

  const handleLoginError = (errorMsg) => {
    if (loginHandledRef.current) return;
    loginHandledRef.current = true;
    if (verificationTimeoutRef.current) clearTimeout(verificationTimeoutRef.current);

    setIsVerifying(false);
    Alert.alert(
      'Login Failed',
      errorMsg || 'Invalid credentials or portal is currently down. Please double-check your Roll No, Full Name, and Password.'
    );
  };

  useEffect(() => {
    return () => {
      if (verificationTimeoutRef.current) clearTimeout(verificationTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setIsOffline(state.isConnected === false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const loadFooterLinks = async () => {
      try {
        const res = await fetch(FOOTER_JSON_URL + '?t=' + Date.now(), { timeout: 5000, signal: controller.signal });
        if (res.ok) {
          const json = await res.json();
          setFooterLinks(json);
          await AsyncStorage.setItem('FOOTER_LINK', JSON.stringify(json));
          return;
        }
        throw new Error('Network fetch failed');
      } catch (err) {
        if (err.name === 'AbortError') return;
        try {
          const cachedLinks = await AsyncStorage.getItem('FOOTER_LINK');
          if (cachedLinks) setFooterLinks(JSON.parse(cachedLinks));
        } catch (cacheErr) {
          console.log('Failed to load link cache:', cacheErr);
        }
      }
    };
    loadFooterLinks();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const loadCreditsData = async () => {
      try {
        const res = await fetch(CREDITS_JSON_URL + '?t=' + Date.now(), { timeout: 5000, signal: controller.signal });
        if (res.ok) {
          const json = await res.json();
          setCreditsData(json);
          await AsyncStorage.setItem('CREDITS_DATA', JSON.stringify(json));
          return;
        }
        throw new Error('Network fetch failed');
      } catch (err) {
        if (err.name === 'AbortError') return;
        try {
          const cachedLinks = await AsyncStorage.getItem('CREDITS_DATA');
          if (cachedLinks) setCreditsData(JSON.parse(cachedLinks));
        } catch (cacheErr) {
          console.log('Failed to load link cache:', cacheErr);
        }
      }
    };
    loadCreditsData();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(DEV_MESSAGE_URL + '?t=' + Date.now(), { signal: controller.signal })
      .then((res) => res.json())
      .then(setDevMessage)
      .catch((err) => {
        if (err.name !== 'AbortError') console.log(err);
      });
    return () => controller.abort();
  }, []);

  const disabledBtnBg = isDark ? theme.separator : '#CBD5E1';
  const submitTextColor = isReadyToSync ? (isDark ? theme.background : '#FFF') : theme.secondary;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={theme.background} />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <SafeAreaView>
            {/* Compact Modern Brand Header */}
            <View style={styles.heroRow} accessible={true} accessibilityRole="header" accessibilityLabel="ArsdSaathi Student Portal Login">
              <View style={[styles.logoWrapper, { backgroundColor: theme.card, borderColor: theme.separator }]} importantForAccessibility="no-hide-descendants">
                <Image source={require('../assets/images/icon.png')} style={styles.logo} resizeMode="contain" />
              </View>
              <View style={styles.heroTextWrap} importantForAccessibility="no-hide-descendants">
                <Text style={[styles.brandTitle, { color: theme.text }]}>ArsdSaathi</Text>
                <Text style={[styles.brandSubtitle, { color: theme.secondary }]}>Sign in with your ARSD portal credentials</Text>
              </View>
            </View>

            {/* Developer Note Banner */}
            {devMessage && devMessage.showMessage && (
              <View
                style={[styles.devCard, { backgroundColor: theme.error + '12', borderColor: theme.error + '40' }]}
                accessible={true}
                accessibilityRole="alert"
                accessibilityLabel={`Developer Note: ${devMessage.message}`}
              >
                <Ionicons name="megaphone-outline" size={18} color={theme.error} style={{ marginRight: 9, marginTop: 1 }} importantForAccessibility="no" />
                <View style={{ flex: 1 }} importantForAccessibility="no-hide-descendants">
                  <Text style={[styles.devTitle, { color: theme.error }]}>Developer Note</Text>
                  <Text style={[styles.devDesc, { color: theme.text }]}>{devMessage.message}</Text>
                </View>
              </View>
            )}

            {/* Compact Login Form Card */}
            <View style={[styles.formCard, { backgroundColor: theme.card, borderColor: theme.separator }]}>
              <View style={[styles.inputWrap, { backgroundColor: theme.background, borderColor: focusedField === 'roll' ? theme.primary : theme.separator }]}>
                <Ionicons name="id-card-outline" size={19} color={focusedField === 'roll' ? theme.primary : theme.secondary} style={styles.inputIcon} importantForAccessibility="no" />
                <TextInput
                  style={[styles.input, { color: theme.text }]}
                  placeholder="Roll No. (e.g. 23/380XX)"
                  placeholderTextColor={theme.secondary}
                  value={roll}
                  onChangeText={setRoll}
                  onFocus={() => setFocusedField('roll')}
                  onBlur={() => setFocusedField(null)}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  onSubmitEditing={() => nameInputRef.current?.focus()}
                  accessibilityLabel="College Roll Number"
                  accessibilityHint="Enter your college roll number"
                />
                {roll.length > 0 && (
                  <TouchableOpacity onPress={() => setRoll('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel="Clear roll number">
                    <Ionicons name="close-circle" size={18} color={theme.secondary} importantForAccessibility="no" />
                  </TouchableOpacity>
                )}
              </View>

              <View style={[styles.inputWrap, { backgroundColor: theme.background, borderColor: focusedField === 'name' ? theme.primary : theme.separator }]}>
                <Ionicons name="person-outline" size={19} color={focusedField === 'name' ? theme.primary : theme.secondary} style={styles.inputIcon} importantForAccessibility="no" />
                <TextInput
                  ref={nameInputRef}
                  style={[styles.input, { color: theme.text }]}
                  placeholder="Full Name (As on ID Card)"
                  placeholderTextColor={theme.secondary}
                  value={fullName}
                  onChangeText={setFullName}
                  onFocus={() => setFocusedField('name')}
                  onBlur={() => setFocusedField(null)}
                  autoCapitalize="words"
                  autoCorrect={false}
                  returnKeyType="next"
                  onSubmitEditing={() => passInputRef.current?.focus()}
                  accessibilityLabel="Full Name"
                  accessibilityHint="Enter your full name exactly as it appears on your ID card"
                />
              </View>

              <View style={[styles.inputWrap, { marginBottom: 8, backgroundColor: theme.background, borderColor: focusedField === 'pass' ? theme.primary : theme.separator }]}>
                <Ionicons name="key-outline" size={19} color={focusedField === 'pass' ? theme.primary : theme.secondary} style={styles.inputIcon} importantForAccessibility="no" />
                <TextInput
                  ref={passInputRef}
                  style={[styles.input, { color: theme.text }]}
                  placeholder="Portal Password"
                  placeholderTextColor={theme.secondary}
                  value={passw}
                  onChangeText={setPassw}
                  onFocus={() => setFocusedField('pass')}
                  onBlur={() => setFocusedField(null)}
                  secureTextEntry={showPassword}
                  returnKeyType="done"
                  onSubmitEditing={() => isReadyToSync && handleLogin()}
                  accessibilityLabel="Portal Password"
                  accessibilityHint="Enter your college portal password"
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={styles.eyeBtn}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Show password' : 'Hide password'}
                >
                  <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={theme.primary} importantForAccessibility="no" />
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.genPassRow}
                onPress={() => Linking.openURL(GENERATE_PASSWORD_URL)}
                accessibilityRole="link"
                accessibilityLabel="First time user? Generate your portal password in browser"
              >
                <Text style={[styles.linkText, { color: theme.primary, fontSize: 12.5 }]} importantForAccessibility="no">
                  First time? Generate your password
                </Text>
                <Ionicons name="open-outline" size={13} color={theme.primary} importantForAccessibility="no" />
              </TouchableOpacity>

              {/* Separated Checkbox & Legal Links for Clean Touch + Screen Reader Navigation */}
              <View style={styles.consentRow}>
                <TouchableOpacity
                  onPress={() => setConsentGiven(!consentGiven)}
                  activeOpacity={0.7}
                  style={styles.checkboxHitArea}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: consentGiven }}
                  accessibilityLabel="Agree to Terms and Privacy Policy"
                >
                  <Ionicons
                    name={consentGiven ? 'checkmark-circle' : 'ellipse-outline'}
                    size={22}
                    color={consentGiven ? theme.primary : theme.secondary}
                    importantForAccessibility="no"
                  />
                </TouchableOpacity>
                <Text style={[styles.consentText, { color: theme.secondary }]}>
                  <Text onPress={() => setConsentGiven(!consentGiven)}>I agree to the </Text>
                  <Text style={[styles.linkText, { color: theme.primary }]} onPress={() => openLegal('terms')} accessibilityRole="link" accessibilityLabel="Read Terms and Conditions">
                    Terms
                  </Text>
                  {' & '}
                  <Text style={[styles.linkText, { color: theme.primary }]} onPress={() => openLegal('privacy')} accessibilityRole="link" accessibilityLabel="Read Privacy Policy">
                    Privacy Policy
                  </Text>
                </Text>
              </View>

              {isVerifying ? (
                <View
                  style={[styles.submitBtn, { backgroundColor: theme.primary, opacity: 0.9 }]}
                  accessible={true}
                  accessibilityState={{ busy: true }}
                  accessibilityLiveRegion="polite"
                  accessibilityLabel={`Verifying credentials. ${progressMsg}`}
                >
                  <ActivityIndicator size="small" color={isDark ? theme.background : '#FFF'} style={{ marginRight: 10 }} />
                  <Text style={[styles.submitText, { color: isDark ? theme.background : '#FFF' }]} importantForAccessibility="no">
                    {progressMsg || 'Verifying...'}
                  </Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={[styles.submitBtn, { backgroundColor: theme.primary }, !isReadyToSync && { backgroundColor: disabledBtnBg }]}
                  onPress={handleLogin}
                  disabled={!isReadyToSync}
                  activeOpacity={0.8}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !isReadyToSync }}
                  accessibilityLabel="Connect Account"
                  accessibilityHint="Logs you in and syncs your college data"
                >
                  <Text style={[styles.submitText, { color: submitTextColor }]} importantForAccessibility="no">
                    Connect Account
                  </Text>
                  <Ionicons name="arrow-forward" size={19} color={submitTextColor} importantForAccessibility="no" />
                </TouchableOpacity>
              )}

              {isVerifying && (
                <ArsdScraper
                  credentials={{ name: fullName.trim(), rollNo: roll.trim(), passw: passw }}
                  onProgress={setProgressMsg}
                  onLoginSuccess={handleLoginSuccess}
                  onFinish={handleLoginSuccess}
                  onError={handleLoginError}
                />
              )}
            </View>

            {/* Unified 3-Item Quick-Access Dock (No Login Required) */}
            <View style={styles.quickDockRow}>
              <TouchableOpacity
                style={[styles.quickDockBtn, { backgroundColor: theme.card, borderColor: theme.separator }]}
                onPress={() => navigation.navigate('Notice')}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="Notices"
                accessibilityHint="View college notices without logging in"
              >
                <Ionicons name="megaphone-outline" size={19} color={theme.primary} importantForAccessibility="no" />
                <Text style={[styles.quickDockText, { color: theme.text }]} importantForAccessibility="no">Notices</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.quickDockBtn, { backgroundColor: theme.card, borderColor: theme.separator }]}
                onPress={() => navigation.navigate('Faq')}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="ArsdSaathi Chatbot"
                accessibilityHint="Open ArsdSaathi FAQ chatbot"
              >
                <Ionicons name="chatbubble-ellipses-outline" size={19} color={theme.primary} importantForAccessibility="no" />
                <Text style={[styles.quickDockText, { color: theme.text }]} importantForAccessibility="no">Chatbot</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.quickDockBtn, { backgroundColor: theme.card, borderColor: theme.separator }]}
                onPress={() => navigation.navigate('Whatsnew')}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel="What's New"
                accessibilityHint="View updates and fixes in this version"
              >
                <Ionicons name="sparkles-outline" size={19} color={theme.primary} importantForAccessibility="no" />
                <Text style={[styles.quickDockText, { color: theme.text }]} importantForAccessibility="no">What&apos;s New</Text>
              </TouchableOpacity>
            </View>

            {/* Compact Help Callout */}
            <View
              style={[styles.helpBanner, { backgroundColor: theme.card, borderColor: theme.separator }]}
              accessible={true}
              accessibilityLabel="Login Issues? Visit the admin office for portal modifications."
            >
              <Ionicons name="information-circle-outline" size={18} color={theme.primary} importantForAccessibility="no" />
              <Text style={[styles.helpText, { color: theme.secondary }]} importantForAccessibility="no">
                <Text style={{ color: theme.text, fontWeight: '700' }}>Login Issues? </Text>
                Visit the admin office for portal modifications.
              </Text>
            </View>

            {/* Footer Section (Unchanged) */}
            <View style={[styles.footerContainer, { backgroundColor: theme.card, marginTop: 22 }]}>
              <View style={styles.footerGrid}>
                <TouchableOpacity style={styles.footerItem} onPress={() => Linking.openURL(footerLinks.STUDENT_PORTAL_URL)} accessibilityRole="link">
                  <Text style={[styles.footerLink, { color: theme.footer }]}>Official Portal</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.footerItem} onPress={() => Linking.openURL(footerLinks.SAMARTH_URL)} accessibilityRole="link">
                  <Text style={[styles.footerLink, { color: theme.footer }]}>Samarth eGov</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.footerItem} onPress={() => Linking.openURL(footerLinks.FEES_PORTAL_URL)} accessibilityRole="link">
                  <Text style={[styles.footerLink, { color: theme.footer }]}>Fee Payment</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.footerItem} onPress={() => Linking.openURL(footerLinks.FEE_STRUCTURE_URL)} accessibilityRole="link">
                  <Text style={[styles.footerLink, { color: theme.footer }]}>Fee Structure</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.footerItem} onPress={() => Linking.openURL(footerLinks.LIBRARY_URL)} accessibilityRole="link">
                  <Text style={[styles.footerLink, { color: theme.footer }]}>Library</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.footerItem} onPress={() => Linking.openURL(footerLinks.SOCIETIES_URL)} accessibilityRole="link">
                  <Text style={[styles.footerLink, { color: theme.footer }]}>Societies</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.footerItem} onPress={() => Linking.openURL(footerLinks.HANDBOOK_URL)} accessibilityRole="link">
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
                <TouchableOpacity style={styles.footerItem} onPress={() => setShowEmailModal(true)} accessibilityRole="button">
                  <Text style={[styles.footerLink, { color: theme.footer }]}>Report an Issue?</Text>
                </TouchableOpacity>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', marginTop: 20 }}>
                <TouchableOpacity onPress={() => Linking.openURL(footerLinks.FACEBOOK_LINK)} accessibilityRole="link" accessibilityLabel="Facebook">
                  <Ionicons name="logo-facebook" size={20} color={theme.primary} importantForAccessibility="no" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => Linking.openURL(footerLinks.INSTAGRAM_LINK)} accessibilityRole="link" accessibilityLabel="Instagram">
                  <Ionicons name="logo-instagram" size={20} color={theme.primary} importantForAccessibility="no" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => Linking.openURL(footerLinks.YOUTUBE_LINK)} accessibilityRole="link" accessibilityLabel="YouTube">
                  <Ionicons name="logo-youtube" size={20} color={theme.primary} importantForAccessibility="no" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => Linking.openURL(footerLinks.X_LINK)} accessibilityRole="link" accessibilityLabel="X, formerly Twitter">
                  <Ionicons name="logo-x" size={20} color={theme.primary} importantForAccessibility="no" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => Linking.openURL(footerLinks.LINKEDIN_LINK)} accessibilityRole="link" accessibilityLabel="LinkedIn">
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
          </SafeAreaView>
        </ScrollView>
      </KeyboardAvoidingView>
      <OfflineBanner />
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
      <EmailModal
        visible={showEmailModal}
        onClose={() => setShowEmailModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 8 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14, paddingHorizontal: 2, marginTop: 30 },
  logoWrapper: { width: 52, height: 52, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  logo: { width: '70%', height: '70%' },
  heroTextWrap: { flex: 1 },
  brandTitle: { fontSize: 21, fontWeight: '800', letterSpacing: -0.3 },
  brandSubtitle: { fontSize: 12.5, fontWeight: '500', marginTop: 1 },
  devCard: { flexDirection: 'row', alignItems: 'flex-start', padding: 11, borderRadius: 12, borderWidth: 1, marginBottom: 14 },
  devTitle: { fontSize: 13, fontWeight: '800', marginBottom: 2 },
  devDesc: { fontSize: 12.5, lineHeight: 17 },
  formCard: { borderRadius: 22, borderWidth: 1, padding: 16, marginBottom: 14 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.2, borderRadius: 13, height: 50, marginBottom: 11, paddingHorizontal: 13 },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, fontSize: 14.5, fontWeight: '500', height: '100%' },
  eyeBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginRight: -4 },
  genPassRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 4, marginBottom: 14, paddingVertical: 2 },
  consentRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  checkboxHitArea: { paddingRight: 8, paddingVertical: 2 },
  consentText: { flex: 1, fontSize: 13, lineHeight: 18 },
  linkText: { fontWeight: '700', textDecorationLine: 'underline' },
  submitBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 50, borderRadius: 14, gap: 8 },
  submitText: { fontSize: 15.5, fontWeight: '700' },
  quickDockRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  quickDockBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 14, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 6 },
  quickDockText: { fontSize: 12.5, fontWeight: '700' },
  helpBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 13, borderRadius: 12, borderWidth: 1 },
  helpText: { flex: 1, fontSize: 12.5, lineHeight: 17 },
  footerContainer: { borderRadius: 24, padding: 20, marginTop: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  footerGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 15 },
  footerItem: { width: '50%', alignItems: 'center' },
  footerLink: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
  footerDivider: { height: 1, width: '100%', marginVertical: 16 },
  footerLegal: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12 },
  footerLegalText: { fontSize: 11, fontWeight: '500' },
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
});
