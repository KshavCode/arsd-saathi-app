import React, { useEffect, useMemo, useState } from 'react';
import { 
  ActivityIndicator, 
  Modal, 
  ScrollView, 
  StyleSheet, 
  Text, 
  TouchableOpacity, 
  View 
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Animatable from 'react-native-animatable';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';

import Header from '@/components/Header';
import OfflineBanner from '@/components/NoInternet';
import AttendanceSummaryCard from '@/components/AttendanceSummaryCard';
import SubjectAttendanceCard from '@/components/SubjectAttendanceCard';
import { getAttendanceStats } from '@/utils/attendanceStats';
import { useTheme } from '@/hooks/useTheme';

// ==========================================
// MAIN SCREEN WRAPPER (State Master)
// ==========================================
export default function AttendanceScreen({ navigation }) {
  const { theme } = useTheme();
  const [activeTab, setActiveTab] = useState('attendance');
  
  // Lifted Shared State
  const [fullData, setFullData] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [loading, setLoading] = useState(true);
  const attendanceStats = useMemo(() => getAttendanceStats(fullData), [fullData]);

  // Fetch data ONCE for the entire screen
  useEffect(() => {
    const fetchLocalData = async () => {
      try {
        const rawData = await AsyncStorage.getItem('ATTENDANCE_DATA');
        if (rawData) {
          const data = JSON.parse(rawData); 
          setFullData(data);
          
          const theorySubjects = data.theory ? Object.keys(data.theory) : [];
          const tutorialSubjects = data.practical ? Object.keys(data.practical) : (data.tutorial ? Object.keys(data.tutorial) : []);
          const uniqueSubjects = [...new Set([...theorySubjects, ...tutorialSubjects])];
          
          setSubjects(uniqueSubjects);
          if (uniqueSubjects.length > 0) {
            setSelectedSubject(uniqueSubjects[0]);
          }
        }
      } catch (error) {
        console.error("Failed to load attendance master data:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchLocalData();
  }, []);

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, styles.centerContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator 
          size="large" 
          color={theme.primary} 
          accessibilityRole="progressbar"
          accessibilityLabel="Loading attendance data"
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <Header navigation={navigation} screenName='ATTENDANCE' />
      
      {/* 1. Tab Switcher */}
      <View 
        style={[styles.tabContainer, { backgroundColor: theme.card, borderColor: theme.secondary }]}
        accessibilityRole="tablist"
      >
        {['attendance', 'evaluator'].map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.tabButton, activeTab === tab && [styles.tabActive, { backgroundColor: theme.primary }]]}
            onPress={() => {
              Haptics.selectionAsync();
              setActiveTab(tab);
            }}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === tab }}
            accessibilityLabel={`${tab} tab`}
            accessibilityHint={`Switches to the ${tab} view`}
          >
            <Text style={[styles.tabText, { color: activeTab === tab ? theme.background : theme.secondary }]}>
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Subject selection is only needed for the evaluator. */}
      {activeTab === 'evaluator' && (
        <View style={styles.controlsRow}>
          <Text style={[styles.selectLabel, { color: theme.secondary }]} nativeID="subject-label">Select Subject:</Text>
          <TouchableOpacity
            style={[styles.dropdown, { backgroundColor: theme.card, borderColor: theme.secondary }]}
            onPress={() => setShowDropdown(true)}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabelledBy="subject-label"
            accessibilityValue={{ text: selectedSubject || 'No subjects available' }}
            accessibilityHint="Opens subject selection menu"
            accessibilityState={{ expanded: showDropdown }}
          >
            <Text style={[styles.dropdownText, { color: theme.text }]} numberOfLines={1} importantForAccessibility="no">
              {selectedSubject || 'No subjects available'}
            </Text>
            <Ionicons name="chevron-down" size={18} color={theme.secondary} importantForAccessibility="no" />
          </TouchableOpacity>

          <Modal visible={showDropdown} transparent animationType="fade" onRequestClose={() => setShowDropdown(false)}>
            <TouchableOpacity
              style={styles.modalBackdrop}
              activeOpacity={1}
              onPressOut={() => setShowDropdown(false)}
              accessibilityRole="button"
              accessibilityLabel="Close subject selection menu"
            >
              <View
                style={[styles.modalListContainer, { backgroundColor: theme.background, borderColor: theme.secondary }]}
                onStartShouldSetResponder={() => true}
              >
                <Text
                  style={[styles.modalListHeader, { color: theme.text, backgroundColor: theme.iconBg, borderColor: theme.primary }]}
                  accessibilityRole="header"
                >
                  Select a Subject
                </Text>
                <ScrollView style={{ maxHeight: 350 }}>
                  {subjects.map((sub) => (
                    <TouchableOpacity
                      key={sub}
                      style={[styles.dropdownItem, { borderBottomColor: theme.secondary }]}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setSelectedSubject(sub);
                        setShowDropdown(false);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: selectedSubject === sub }}
                      accessibilityLabel={sub}
                    >
                      <Text
                        style={[styles.dropdownItemText, { color: theme.secondary }, selectedSubject === sub && { color: theme.primary, fontWeight: '700' }]}
                        importantForAccessibility="no"
                      >
                        {sub}
                      </Text>
                      {selectedSubject === sub && <Ionicons name="checkmark" size={16} color={theme.primary} importantForAccessibility="no" />}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            </TouchableOpacity>
          </Modal>
        </View>
      )}

      {/* 3. Tab Contents */}
      {activeTab === 'attendance' ? (
        <AttendanceView stats={attendanceStats} />
      ) : (
        <PredictView fullData={fullData} selectedSubject={selectedSubject} />
      )}
      <OfflineBanner />
    </SafeAreaView>
  );
}

function AttendanceView({ stats }) {
  const { theme } = useTheme();

  return (
    <ScrollView
      style={styles.tabScrollView}
      contentContainerStyle={styles.attendanceContent}
      showsVerticalScrollIndicator={false}
    >
      <AttendanceSummaryCard stats={stats} />
      {stats.subjects.length > 0 ? (
        <>
          <Text style={[styles.subjectListTitle, { color: theme.text }]} accessibilityRole="header">
            Attendance by subject
          </Text>
          {stats.subjects.map((subjectStats) => (
            <SubjectAttendanceCard key={subjectStats.subject} stats={subjectStats} />
          ))}
        </>
      ) : (
        <Animatable.View
          style={[styles.emptyCard, { backgroundColor: theme.card }]}
          accessible
          accessibilityRole="alert"
          accessibilityLabel="No monthly subject attendance records were found. Verify your attendance on the college portal."
          animation="zoomIn"
          duration={500}
          useNativeDriver
        >
          <View style={[styles.emptyIconCtx, { backgroundColor: theme.background }]} importantForAccessibility="no-hide-descendants">
            <Ionicons name="calendar-outline" size={42} color={theme.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: theme.text }]} importantForAccessibility="no">
            No subject records found
          </Text>
          <Text style={[styles.emptySub, { color: theme.secondary }]} importantForAccessibility="no">
            Verify your attendance on the college portal and sync again.
          </Text>
        </Animatable.View>
      )}
    </ScrollView>
  );
}

// ==========================================
// 2. PREDICT VIEW CONTENT
// ==========================================
function PredictView({ fullData, selectedSubject }) {
  const { theme } = useTheme();
  
  const [selectedType, setSelectedType] = useState('TH');
  const [attendCount, setAttendCount] = useState(0);
  const [bunkCount, setBunkCount] = useState(0);

  useEffect(() => {
    setAttendCount(0);
    setBunkCount(0);
  }, [selectedSubject, selectedType]);

  const getVal = (row, ...keys) => {
    for (const key of keys) {
      if (row[key] !== undefined && row[key] !== null && row[key] !== "") return parseInt(row[key], 10) || 0;
    }
    return 0;
  };

  const currentStats = useMemo(() => {
    if (!fullData || !selectedSubject) return { attended: 0, held: 0, percentage: 0 };
    const targetObject = selectedType === 'TH' ? fullData.theory : (fullData.practical || fullData.tutorial);
    const rows = targetObject?.[selectedSubject] || [];

    let attended = 0;
    let held = 0;

    rows.forEach(row => {
      attended += getVal(row, 'Final Lect. Attended', 'LECT_ATTD', 'Lecture Attended');
      held += getVal(row, 'Final Lect. Held', 'LECT_HELD', 'Lecture Delivered');
    });

    const percentage = held === 0 ? 0 : (attended / held) * 100;
    return { attended, held, percentage: percentage.toFixed(1) };
  }, [fullData, selectedSubject, selectedType]);

  const prediction = useMemo(() => {
    const { attended, held } = currentStats;
    const newAttended = attended + attendCount;
    const newHeld = held + attendCount + bunkCount;
    const newPercentage = newHeld === 0 ? 0 : (newAttended / newHeld) * 100;
    
    let insight = "";
    let insightColor = theme.secondary;
    
    if (held > 0) {
      const target = 0.67;
      const currentDecimal = attended / held;
      if (currentDecimal >= target) {
        const safeBunks = Math.floor((attended - (target * held)) / target);
        if (safeBunks > 0) {
          insight = `You can safely bunk ${safeBunks} more class${safeBunks > 1 ? 'es' : ''} and stay above 67%.`;
          insightColor = theme.success;
        } else {
          insight = `You are exactly at the border! Don't bunk the next class.`;
          insightColor = theme.secondary;
        }
      } else {
        const reqClasses = Math.ceil(((target * held) - attended) / 0.33);
        insight = `You need to attend ${reqClasses} more class(es) to reach 67%.`;
        insightColor = theme.error;
      }
    }
    
    return { newPercentage: newPercentage.toFixed(1), insight, insightColor, isLow: newPercentage < 67 };
  }, [currentStats, attendCount, bunkCount, theme]);

  return (
    <ScrollView
      style={styles.tabScrollView}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 48 }}
    >
      
      {/* Type toggle (Theory vs Practical) */}
      <Animatable.View animation='fadeInRight' duration={500} useNativeDriver style={{ marginBottom: 15 }}>
        <TouchableOpacity 
          style={[styles.compactPill, { borderColor: theme.secondary, backgroundColor: theme.card }]} 
          onPress={() => {
            Haptics.selectionAsync();
            setSelectedType(selectedType === 'TH' ? 'PR' : 'TH');
          }}
          accessibilityRole="button"
          accessibilityLabel={`Toggle evaluation type. Currently evaluating: ${selectedType === 'TH' ? 'Theory Lectures' : 'Practical or Tutorials'}`}
          accessibilityHint="Double tap to switch between theory and practical evaluation"
        >
          <Text style={[styles.compactPillText, { color: theme.text, fontSize: 14 }]} importantForAccessibility="no">
            Evaluating: <Text style={{ color: theme.primary }}>{selectedType === 'TH' ? 'Theory Lectures' : 'Practical / Tutorials'}</Text>
          </Text>
          <Ionicons name="swap-horizontal" size={16} color={theme.primary} style={{ marginLeft: 8 }} importantForAccessibility="no"/>
        </TouchableOpacity>
      </Animatable.View>

      {currentStats.held === 0 ? (
        <Animatable.View 
          style={[styles.emptyCard, { backgroundColor: theme.card }]} 
          animation='fadeInLeft' 
          duration={500} 
          useNativeDriver
          accessible={true}
          accessibilityRole="alert"
          accessibilityLabel={`No ${selectedType === 'TH' ? 'Theory' : 'Practical'} data found for this subject. Try switching the evaluation mode above.`}
        >
          <Ionicons name="information-circle-outline" size={32} color={theme.secondary} style={{ marginBottom: 10 }} importantForAccessibility="no" />
          <Text style={{ color: theme.text, textAlign: 'center', fontWeight: '500' }} importantForAccessibility="no">
            No {selectedType === 'TH' ? 'Theory' : 'Practical'} data found for this subject.
          </Text>
          <Text style={{ color: theme.secondary, textAlign: 'center', fontSize: 13, marginTop: 5 }} importantForAccessibility="no">
            Try switching the evaluation mode above.
          </Text>
        </Animatable.View>
      ) : (
        <Animatable.View animation='fadeInLeft' duration={600} delay={100} useNativeDriver>
          <Text 
            style={[styles.sectionLabel, { color: theme.secondary }]} 
            accessibilityRole="header"
          >
            1. CURRENT STATS
          </Text>
          
          <View 
            style={[styles.statusCard, { backgroundColor: theme.card }]}
            accessible={true}
            accessibilityLabel={`Current Stats: You have attended ${currentStats.attended} out of ${currentStats.held} classes, maintaining ${currentStats.percentage} percent.`}
          >
            <View style={styles.statusCol} importantForAccessibility="no-hide-descendants">
              <Text style={[styles.statusVal, { color: theme.text }]}>{currentStats.attended}/{currentStats.held}</Text>
              <Text style={[styles.statusLabel, { color: theme.secondary }]}>Classes Attended</Text>
            </View>
            <View style={[styles.statusDivider, { backgroundColor: theme.secondary }]} />
            <View style={styles.statusCol} importantForAccessibility="no-hide-descendants">
              <Text style={[styles.statusVal, { color: Number(currentStats.percentage) < 67 ? theme.error : theme.success }]}>{currentStats.percentage}%</Text>
              <Text style={[styles.statusLabel, { color: theme.secondary }]}>Current Total</Text>
            </View>
          </View>

          <View style={{ backgroundColor: theme.card }}>
            <View 
              style={styles.insightBox}
              accessible={true}
              accessibilityRole="alert"
              accessibilityLabel={`Prediction Insight: ${prediction.insight}`}
            >
              <Ionicons name="bulb-outline" size={25} color={prediction.insightColor} importantForAccessibility="no" />
              <Text style={[styles.insightText, { color: prediction.insightColor }]} importantForAccessibility="no">{prediction.insight}</Text>
            </View>
            <Text style={{ color: theme.primary, padding: 16, paddingTop: 0, fontSize: 13 }}>Reminder: A 2-hour class gives you 2 points worth of attendance!</Text>
          </View>

          <Text 
            style={[styles.sectionLabel, { color: theme.secondary, marginTop: 20 }]} 
            accessibilityRole="header"
          >
            2. Plan Future Classes
          </Text>  
          
          <View style={styles.controlsGrid}>
            <View style={[styles.controlBox, { backgroundColor: theme.card }]}>
              <Text style={[styles.controlLabel, { color: theme.success }]}>To Attend</Text>
              <View style={styles.counterRow}>
                <TouchableOpacity 
                  style={[styles.counterBtn, { backgroundColor: theme.background }]} 
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setAttendCount(Math.max(0, attendCount - 1));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease classes to attend"
                >
                  <Ionicons name="remove" size={25} color={theme.primary} />
                </TouchableOpacity>
                <Text 
                  style={[styles.counterVal, { color: theme.text }]}
                  accessibilityRole="text"
                  accessibilityLabel={`${attendCount} classes to attend`}
                >
                  {attendCount}
                </Text>
                <TouchableOpacity 
                  style={[styles.counterBtn, { backgroundColor: theme.background }]} 
                  onPress={() => { 
                    if (attendCount < 15) {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setAttendCount(Math.max(0, attendCount + 1));
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Increase classes to attend"
                >
                  <Ionicons name="add" size={25} color={theme.primary} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={[styles.controlBox, { backgroundColor: theme.card }]}>
              <Text style={[styles.controlLabel, { color: theme.error }]}>To Miss</Text>
              <View style={styles.counterRow}>
                <TouchableOpacity 
                  style={[styles.counterBtn, { backgroundColor: theme.background }]} 
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setBunkCount(Math.max(0, bunkCount - 1));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease classes to miss"
                >
                  <Ionicons name="remove" size={25} color={theme.primary} />
                </TouchableOpacity>
                <Text 
                  style={[styles.counterVal, { color: theme.text }]}
                  accessibilityRole="text"
                  accessibilityLabel={`${bunkCount} classes to miss`}
                >
                  {bunkCount}
                </Text>
                <TouchableOpacity 
                  style={[styles.counterBtn, { backgroundColor: theme.background }]} 
                  onPress={() => { 
                    if (bunkCount < 15) {
                      const nextBunk = bunkCount + 1;
                      setBunkCount(nextBunk);
                      const nextHeld = currentStats.held + attendCount + nextBunk;
                      const nextAtt = currentStats.attended + attendCount;
                      if (nextHeld > 0 && (nextAtt / nextHeld) < 0.67) {
                        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                      } else {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Increase classes to miss"
                >
                  <Ionicons name="add" size={25} color={theme.primary} />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View 
            style={[styles.resultCard, { backgroundColor: prediction.isLow ? theme.error : theme.success }]}
            accessible={true}
            accessibilityLiveRegion="polite"
            accessibilityLabel={`Predicted Attendance is ${prediction.newPercentage} percent. Based on a total of ${currentStats.attended + attendCount} classes attended out of ${currentStats.held + attendCount + bunkCount} future classes.`}
          >
            <Text style={styles.resultLabel} importantForAccessibility="no">Predicted Attendance (x)</Text>
            <Text style={styles.resultVal} importantForAccessibility="no">{prediction.newPercentage}%</Text>
            <Text style={styles.resultSub} importantForAccessibility="no">({currentStats.attended + attendCount} / {currentStats.held + attendCount + bunkCount} classes)</Text>
          </View>
        </Animatable.View>
      )}

      <View style={{ padding: 10 }} accessible={true} accessibilityLabel="Marks Reward System Guidelines">
        <Text style={[styles.infoText, { color: theme.secondary, fontSize: 18, marginTop: 10, textAlign: 'justify' }]} accessibilityRole="header">MARKS REWARD SYSTEM</Text>
        <Text style={[styles.infoText, { color: theme.secondary, textAlign: 'justify' }]}>Greater than 85% = 6 marks</Text>
        <Text style={[styles.infoText, { color: theme.secondary, textAlign: 'justify' }]}>80% to 85% = 4.8 marks</Text>
        <Text style={[styles.infoText, { color: theme.secondary, textAlign: 'justify' }]}>75% to 80% = 3.6 marks</Text>
        <Text style={[styles.infoText, { color: theme.secondary, textAlign: 'justify' }]}>70% to 75% = 2.4 marks</Text>
        <Text style={[styles.infoText, { color: theme.secondary, textAlign: 'justify' }]}>67% to 70% = 1.2 marks</Text>
        <Text style={[styles.infoText, { color: theme.secondary, textAlign: 'justify', fontStyle: 'italic' }]}>No marks are awarded for attendance below 67%</Text>
      </View>
    </ScrollView>
  );
}

// ==========================================
// 3. CONSOLIDATED STYLES
// ==========================================
const styles = StyleSheet.create({
  container: { flex: 1, minHeight: 0, paddingHorizontal: 16, paddingTop: 10 },
  tabContainer: { flexDirection: 'row', borderRadius: 16, padding: 5, marginBottom: 15, borderWidth: 0.5 },
  tabButton: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center' },
  tabActive: { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, elevation: 2 },
  tabText: { fontSize: 14, fontWeight: '700' },
  centerContainer: { flex: 1, height: 400, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 30 },
  emptyIconCtx: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', marginBottom: 20 },
  emptyTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 8 },
  emptySub: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  emptyCard: { padding: 30, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 20 },
  tabScrollView: { flex: 1, minHeight: 0 },
  attendanceContent: { flexGrow: 1, paddingBottom: 48 },
  subjectListTitle: { fontSize: 17, fontWeight: '800', marginBottom: 10 },
  sectionLabel: { fontSize: 14, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },
  controlsRow: { marginBottom: 15, zIndex: 10 },
  selectLabel: { fontSize: 13, marginBottom: 8, fontWeight: '600' },
  dropdown: { paddingVertical: 14, paddingHorizontal: 16, borderWidth: 1, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dropdownText: { fontSize: 15, fontWeight: '600', flex: 1 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalListContainer: { width: '100%', borderRadius: 16, borderWidth: 1, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, elevation: 10 },
  modalListHeader: { fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase', padding: 16, borderBottomWidth: 0.5 },
  dropdownItem: { paddingVertical: 16, paddingHorizontal: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 0.5 },
  dropdownItemText: { fontSize: 15 },
  compactPill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 14, borderRadius: 12, borderWidth: 1 },
  compactPillText: { fontSize: 15, fontWeight: '700' }, 
  statusCard: { flexDirection: 'row', padding: 15, paddingBottom: 0 },
  statusCol: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  statusDivider: { width: 1, height: '80%', alignSelf: 'center' },
  statusVal: { fontSize: 26, fontWeight: 'bold', marginBottom: 4 },
  statusLabel: { fontSize: 12, fontWeight: '500' },
  insightBox: { flexDirection: 'row', padding: 16, alignItems: 'center', marginBottom: 10, gap: 10 },
  insightText: { flex: 1, fontSize: 15, fontWeight: '600', lineHeight: 20 },
  controlsGrid: { flexDirection: 'row', justifyContent: 'space-between', gap: 15, marginBottom: 25 },
  controlBox: { flex: 1, borderRadius: 16, padding: 15, alignItems: 'center' },
  controlLabel: { fontSize: 15, fontWeight: '700', marginBottom: 15 },
  counterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 15 },
  counterBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  counterVal: { fontSize: 22, fontWeight: 'bold', width: 30, textAlign: 'center' },
  resultCard: { marginBottom: 20, borderRadius: 16, padding: 25, alignItems: 'center', justifyContent: 'center' },
  resultLabel: { fontSize: 14, color: 'rgba(255,255,255,0.8)', fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 5 },
  resultVal: { fontSize: 48, color: '#FFF', fontWeight: '900', marginBottom: 5 },
  resultSub: { fontSize: 13, color: 'rgba(255,255,255,0.9)', fontWeight: '500' },
  infoText: { fontSize: 14, fontWeight: '700', letterSpacing: 0.5, marginBottom: 5, textAlign: 'center' }
});