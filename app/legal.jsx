import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Header from '@/components/Header';
import { useTheme } from '@/hooks/useTheme';

const TERMS_SECTIONS = [
  {
    title: '1. Independent Service',
    bullets: [
      'Non-Official: ArsdSaathi is an independent utility tool. It is not an official application of Atma Ram Sanatan Dharma College or its administration.',
      'No Affiliation: This app is built by students to improve the mobile experience of accessing student data. Use of this app does not replace the official college portal.',
    ],
  },
  {
    title: '2. Information Accuracy',
    bullets: [
      'Data Source: All information (attendance, profile, faculty) is fetched directly from the official college portal.',
      'Verification: We are not responsible for errors or discrepancies in the original portal data. For official records, please always refer to the college administration or the web portal.',
    ],
  },
  {
    title: '3. App Stability & Updates',
    bullets: [
      'Scraper Logic: Because the app relies on "scraping" the official website, changes to the college\'s web portal may cause the app to stop working temporarily.',
      'Maintenance: We will try our best to release updates and fixes (Patches) in a timely manner, but we do not guarantee 100% uptime.',
    ],
  },
  {
    title: '4. Timetable Sharing (User Generated Content)',
    bullets: [
      'Public Codes: When a user generates an export code for their timetable, they acknowledge that any person with access to that code can view the scheduled classes and room numbers contained within.',
      'Content Accuracy: While the app facilitates sharing, the developer is not liable for academic consequences resulting from incorrect or outdated timetable data manually entered or shared by users.',
    ],
  },
  {
    title: '5. User Responsibility',
    bullets: [
      'Device Security: Since your data is stored locally on your phone, you are responsible for keeping your device secure.',
      'Fair Use: You agree not to use the app to attempt unauthorized access to portal or to interfere with the college\'s server operations.',
    ],
  },
  {
    title: '6. Accuracy of Predictions',
    paragraphs: [
      'The "Attendance Predictor" features are provided for informational and estimation purposes only. While the app strives for mathematical accuracy based on provided data, these projections do not account for teacher-specific adjustments, late portal entries, or manual overrides by the College administration.',
    ],
  },
  {
    title: '7. The "Bunk" Clause',
    paragraphs: [
      'Users are solely responsible for their actual attendance. ArsdSaathi shall not be held liable for any academic consequences—including but not limited to being barred from examinations or loss of internal assessment marks—resulting from a user\'s decision to miss classes based on app projections.',
    ],
  },
  {
    title: '8. Limitation of Liability',
    paragraphs: [
      'The developers of ArsdSaathi shall not be held liable for any data loss, account issues, or academic consequences resulting from the use of this application. This app is provided "as-is" without any warranties.',
    ],
  },
];

const PRIVACY_SECTIONS = [
  {
    title: '1. Data Collection & Usage',
    bullets: [
      'No Server-Side Storage: ArsdSaathi does not have a central database or backend server. We do not collect, store, or monitor your personal information.',
      'Direct Integration: The app connects directly to the official ARSD College Student Portal. It acts as a specialized browser that fetches your information and displays it in a mobile-friendly format.',
    ],
  },
  {
    title: '2. Local Storage',
    bullets: [
      'Credentials: Your College Roll Number, Name, and Date of Birth are stored locally on your device using AsyncStorage. This is done solely to keep you logged in and allow for offline access to your synced data.',
      'Timetable Data: Any schedule data you input or import is stored strictly on your device. This data is not synced to any cloud service by the app.',
      'Encryption: Data stored on your device is sandboxed by the Android operating system, meaning other apps cannot access ArsdSaathi\'s local storage.',
    ],
  },
  {
    title: '3. Third-Party Services',
    bullets: [
      'Analytics: We do not use any third-party analytics to track your usage patterns.',
      'External Links: The app provides shortcuts to college website, portal and developer links.',
    ],
  },
  {
    title: '4. Data Deletion',
    paragraphs: [
      'You can delete all your data instantly by clicking "Logout" inside the app or by clearing the app\'s cache/storage in your phone\'s Android settings.',
    ],
  },
  {
    title: '5. Data Sharing',
    bullets: [
      'Timetable Codes: The "Export" feature generates a Base64 encoded string of your local timetable. This code contains your schedule, room numbers, and subject names.',
      'User Responsibility: By sharing this code, you are voluntarily disclosing your schedule. ArsdSaathi does not facilitate the transmission of this code; it is entirely up to the user to share it via third-party messaging apps (e.g., WhatsApp, Telegram).',
    ],
  },
  {
    title: '6. Device Permissions',
    bullets: [
      'Storage/Clipboard: The app requires access to your clipboard solely for the purpose of copying/pasting timetable sharing codes. This access is manual and triggered only by user action.',
    ],
  },
  {
    title: '7. Contact',
    paragraphs: ['For any privacy-related concerns, please reach out to: arsdsaathi.help@gmail.com'],
  },
];

function PolicyContent({ sections, theme }) {
  return (
    <>
      {sections.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>{section.title}</Text>
          {section.paragraphs?.map((paragraph) => (
            <Text key={paragraph} style={[styles.body, { color: theme.secondary }]}>
              {paragraph}
            </Text>
          ))}
          {section.bullets?.map((bullet) => (
            <View key={bullet} style={styles.bulletRow}>
              <Text style={[styles.bullet, { color: theme.primary }]}>{"\u2022"}</Text>
              <Text style={[styles.body, styles.bulletText, { color: theme.secondary }]}>{bullet}</Text>
            </View>
          ))}
        </View>
      ))}
    </>
  );
}

export default function LegalScreen({ navigation, route }) {
  const { theme } = useTheme();
  const activeSection = route.params?.section === 'privacy' ? 'privacy' : 'terms';
  const isTerms = activeSection === 'terms';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <Header screenName="LEGAL" navigation={navigation} />
      <View style={[styles.tabs, { backgroundColor: theme.card, borderColor: theme.borderColor }]}>
        {[
          { label: 'Terms & Conditions', section: 'terms' },
          { label: 'Privacy Policy', section: 'privacy' },
        ].map((tab) => {
          const selected = activeSection === tab.section;
          return (
            <TouchableOpacity
              key={tab.section}
              onPress={() => navigation.setParams({ section: tab.section })}
              style={[styles.tab, selected && { backgroundColor: theme.primary }]}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
            >
              <Text style={[styles.tabText, { color: selected ? theme.background : theme.secondary }]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <ScrollView
        key={activeSection}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.title, { color: theme.text }]}>
          {isTerms ? 'Terms of Use' : 'Privacy Policy'}
        </Text>
        {isTerms ? (
          <Text style={[styles.body, { color: theme.secondary }]}>
            By using ArsdSaathi, you agree to the following terms. This document is designed to protect both you (the student) and us (the developers).
          </Text>
        ) : (
          <Text style={[styles.body, { color: theme.secondary }]}>
            ArsdSaathi is built with a &quot;Privacy-by-Design&quot; philosophy. We believe your academic data belongs to you and should remain under your control.
          </Text>
        )}
        <PolicyContent sections={isTerms ? TERMS_SECTIONS : PRIVACY_SECTIONS} theme={theme} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 10 },
  tabs: { flexDirection: 'row', borderWidth: 1, borderRadius: 14, padding: 4, marginBottom: 8 },
  tab: { flex: 1, minHeight: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  tabText: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  content: { paddingTop: 12, paddingBottom: 36 },
  title: { fontSize: 23, fontWeight: '800', marginBottom: 10 },
  section: { marginTop: 22 },
  sectionTitle: { fontSize: 17, fontWeight: '700', marginBottom: 8 },
  body: { fontSize: 14, lineHeight: 22, marginBottom: 8 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 5 },
  bullet: { fontSize: 17, lineHeight: 22, marginRight: 9 },
  bulletText: { flex: 1, marginBottom: 0 },
});
