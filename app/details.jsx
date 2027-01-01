import React, { useEffect, useState, useRef } from 'react';
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Animatable from 'react-native-animatable';
import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import Header from '@/components/Header';
import OfflineBanner from '@/components/NoInternet';
import { useTheme } from '@/hooks/useTheme';
import * as Clipboard from 'expo-clipboard'


// Helper
const titleCase = (str) => str ? str.toLowerCase().replace(/\b\w/g, s => s.toUpperCase()) : '';

// Main Screen
export default function AttendanceScreen({ navigation }) {
  const { theme } = useTheme();
  const [activeTab, setActiveTab] = useState('basic');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <Header navigation={navigation} screenName='DETAILS' />
      <View style={[styles.tabContainer, { backgroundColor: theme.card, borderColor: theme.secondary }]} accessibilityRole="tablist">
        {['basic', 'faculty'].map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.tabButton, activeTab === tab && [styles.tabActive, { backgroundColor: theme.primary }]]}
            onPress={() => setActiveTab(tab)}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === tab }}
            accessibilityLabel={`${tab} details tab`}
          >
            <Text style={[styles.tabText, { color: activeTab === tab ? theme.background : theme.secondary }]}>
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      {activeTab === 'basic' ? <BasicView /> : <FacultyView />}
      <OfflineBanner />
    </SafeAreaView>
  );
}

// Basic Details Tab
function CopyIconButton({ onPress, size, color, successColor }) {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  const handlePress = async () => {
    await onPress();
    setCopied(true);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setCopied(false), 2000);
  };

  return (
    <TouchableOpacity onPress={handlePress} style={styles.copyButton}>
      <Ionicons
        name={copied ? 'checkmark-outline' : 'copy-outline'}
        size={size}
        color={copied ? successColor : color}
      />
    </TouchableOpacity>
  );
}

function BasicView() {
  const {theme} = useTheme();
  const [profileData, setProfileData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        const basicRaw = await AsyncStorage.getItem('BASIC_DETAILS');
        const credsRaw = await AsyncStorage.getItem('USER_CREDENTIALS');
        let combinedData = basicRaw ? JSON.parse(basicRaw) : {};
        if (credsRaw) {
          const creds = JSON.parse(credsRaw);
          combinedData.name = combinedData.name || creds.name;
          combinedData.rollNo = combinedData.rollNo || creds.rollNo;
        }
        setProfileData(combinedData);
      } catch (error) {
        console.error("Error loading Profile data:", error);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);



  const displayFields = [
    { key: 'name', label: 'Student Name', icon: 'person' },
    { key: 'rollNo', label: 'College Roll No.', icon: 'id-card' },
    { key: 'enrollmentNumber', label: 'Enrollment No.', icon: 'document-text' },
    { key: 'course', label: 'Course', icon: 'school' },
    { key: 'year', label: 'Current Year', icon: 'calendar' },
    { key: 'fatherName', label: "Father's Name", icon: 'people' },
    { key: 'email', label: 'Email Address', icon: 'mail' },
    { key: 'mobile', label: 'Mobile Number', icon: 'call' },
    { key: 'address', label: 'Permanent Address', icon: 'location' },
  ];

  const handleCopy = async (value) => {
    await Clipboard.setStringAsync(value);
    Toast.show({position: 'top', topOffset:50, type:'success', text1:'Copied To Clipboard!', text2: 'The text has been copied to clipboard!', props: {borderColor: theme.success, bg: theme.card, text1Color: theme.success, text2Color: theme.secondary}});
  }

  // Detail Row Component
  const DetailRow = ({ label, value, icon, isLast, delay }) => (
    <Animatable.View
      style={[styles.detailRow, !isLast && { borderBottomColor: theme.background, borderBottomWidth: 1 }]}
      accessible={true}
      accessibilityRole="text"
      accessibilityLabel={`${label}: ${value || "Not available"}`}
      animation="zoomIn"
      duration={500}
      delay={delay}
      useNativeDriver
    >
      <View style={[styles.iconBox, { backgroundColor: theme.background + '70' }]} importantForAccessibility="no-hide-descendants">
        <Ionicons name={icon} size={20} color={theme.primary} />
      </View>
      <View style={styles.detailTextContainer} importantForAccessibility="no-hide-descendants">
        <Text style={[styles.detailLabel, { color: theme.secondary }]}>{label}</Text>
        <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }} >
          <Text style={[styles.detailValue, { color: theme.text }]}>{value || "N/A"}</Text>
          <CopyIconButton onPress={() => handleCopy(value)} size={15} color={theme.secondary} successColor={theme.success} />
        </View>
      </View>
    </Animatable.View>
  );

  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: 30 }} showsVerticalScrollIndicator={false}>
      {loading ? (
        <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 50 }} accessibilityRole="progressbar" accessibilityLabel="Loading personal details" />
      ) : (
        <View style={{ backgroundColor: theme.card, borderColor: theme.background }}>
          {profileData ? displayFields.map((field, index) => (
            <DetailRow
              key={field.key}
              label={field.label}
              value={profileData[field.key]}
              icon={field.icon}
              theme={theme}
              isLast={index === displayFields.length - 1}
              delay={index * 50}
            />
          )) : (
            <View style={{ padding: 40, alignItems: 'center' }} accessible={true} accessibilityRole="alert" accessibilityLabel="Warning: No details found.">
              <Ionicons name="alert-circle-outline" size={40} color={theme.secondary} importantForAccessibility="no" />
              <Text style={{ color: theme.secondary, marginTop: 10 }} importantForAccessibility="no">No details found.</Text>
            </View>
          )}
        </View>
      )}
    </ScrollView>
  );
}

// Faculty Tab
function FacultyView() {
  const {theme} = useTheme();
  const [facultyList, setFacultyList] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadData = async () => {
      try {
        const rawData = await AsyncStorage.getItem('FACULTY_DATA');
        if (rawData) {
          const parsedData = JSON.parse(rawData);
          setFacultyList(Array.isArray(parsedData) ? parsedData : [parsedData]);
        }
      } catch (error) {
        console.error("Error loading faculty data:", error);
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const handleCopy = async (name, fac_code, subject, sub_code, sec) => {
    const str = `${name} - ${fac_code}\n${subject} - ${sub_code}\nSection ${sec}`
    await Clipboard.setStringAsync(str);
    Toast.show({position: 'top', topOffset:50, type:'success', text1:'Copied To Clipboard!', text2: 'The text has been copied to clipboard!', props: {borderColor: theme.success, bg: theme.card, text1Color: theme.success, text2Color: theme.secondary}});
  }

  // Faculty Card Component
  const FacultyCard = ({ data, theme, delay }) => {
    const facultyName = data.FAC_NAME || "Unknown Faculty";
    const paperName = data.PAPER_NAME || data.Subject || "N/A";
    const section = data["PAPER SECTION"] || data["Section"];
    const accessibilityString = `Faculty Name: ${facultyName}. Teaching Subject: ${paperName}. ${section ? `Section: ${section}.` : 'N/A'}`;

    return (
      <Animatable.View
        style={[styles.facultyCard, { backgroundColor: theme.card, borderColor: theme.primary + '40' }]}
        accessible={true}
        accessibilityRole="text"
        accessibilityLabel={accessibilityString}
        animation='fadeInLeft'
        delay={delay}
        duration={500}
        useNativeDriver
      >
        <View style={styles.cardHeader} importantForAccessibility="no-hide-descendants">
          <View style={styles.headerTextCtx}>
            <View style={{flexDirection:'row', alignItems:'center', justifyContent:'space-between'}}>
              <Text style={[styles.teacherName, { color: theme.text }]}>{titleCase(facultyName)}</Text>
              <CopyIconButton onPress={() => handleCopy(titleCase(facultyName), data.FAC_CODE, paperName, data.PAPER_ID, section)} size={20} color={theme.text} successColor={theme.success} />
            </View>
            <Text style={[styles.teacherCode, { color: theme.secondary }]}>{data.FAC_CODE ? `Faculty Code: ${data.FAC_CODE}` : "No Code"}</Text>
          </View>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.borderColor }]} />
        <View style={styles.cardBody} importantForAccessibility="no-hide-descendants">
          <Text style={[styles.label, { color: theme.secondary }]}>Teaching Subject</Text>
          <Text style={[styles.paperName, { color: theme.text }]}>{paperName}</Text>
          <View style={styles.badgesRow}>
            <View style={[styles.badge, { backgroundColor: theme.background+'70' }]}>
              <Ionicons name="document-text-outline" size={12} color={theme.primary} style={{ marginRight: 4 }} />
              <Text style={[styles.badgeText, { color: theme.primary }]}>{data["Paper Code"] || data.PAPER_ID || "No ID"}</Text>
            </View>
            {section && (
              <View style={[styles.badge, { backgroundColor: theme.background+'70' }]}>
                <Ionicons name="people-outline" size={12} color={theme.primary} style={{ marginRight: 4 }} />
                <Text style={[styles.badgeText, { color: theme.primary }]}>Sec: {section}</Text>
              </View>
            )}
          </View>
        </View>
      </Animatable.View>
    );
  };

  return (
    <>
      {loading ? (
        <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: 50 }} accessibilityRole="progressbar" accessibilityLabel="Loading faculty data" />
      ) : facultyList.length === 0 ? (
        <View style={styles.centerContainer} accessible={true} accessibilityRole="alert" accessibilityLabel="No faculty details found.">
          <Ionicons name="people-outline" size={48} color={theme.secondary} style={{ marginBottom: 10, opacity: 0.5 }} importantForAccessibility="no" />
          <Text style={{ color: theme.secondary }} importantForAccessibility="no">No faculty details found.</Text>
        </View>
      ) : (
        <FlatList
          data={facultyList}
          keyExtractor={(item, index) => index.toString()}
          renderItem={({ index, item }) => <FacultyCard data={item} theme={theme} delay={index*150}/>}
          contentContainerStyle={{ paddingBottom: 20 }}
          showsVerticalScrollIndicator={false}
        />
      )}
    </>
  );
}

// Styles
const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 10 },
  centerContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 50 },
  tabContainer: { flexDirection: 'row', borderRadius: 16, padding: 5, marginBottom: 15, borderWidth: 0.5 },
  tabButton: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center' },
  tabActive: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, elevation: 2 },
  tabText: { fontSize: 14, fontWeight: '700' },
  detailRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 16 },
  iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 16 },
  detailTextContainer: { flex: 1, minWidth: 0 },
  detailLabel: { fontSize: 11, fontWeight: '700', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.5, opacity: 0.8 },
  detailValue: { flex: 1, minWidth: 0, flexShrink: 1, fontSize: 15, fontWeight: '500', flexWrap: 'wrap' },
  copyButton: { width: 32, height: 32, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  facultyCard: { borderWidth: 1, borderRadius: 16, marginBottom: 16, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2, overflow: 'hidden'},
  cardHeader: { flexDirection: 'row', alignItems: 'center', padding: 16},
  headerTextCtx: {flex: 1},
  teacherName: { flex: 1, minWidth: 0, flexShrink: 1, fontSize: 16, fontWeight: '700', marginBottom: 4},
  teacherCode: {fontSize: 12,fontWeight: '500'},
  divider: { height: 1, width: '100%'},
  cardBody: { padding: 16, paddingTop: 14},
  label: { fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 4, fontWeight: '700', opacity: 0.8},
  paperName: { fontSize: 15, fontWeight: '600', lineHeight: 22, marginBottom: 14},
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8},
  badgeText: { fontSize: 12, fontWeight: '700'},
});
