import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import { HELP_EMAIL } from '@/constants/links';
import { useTheme } from '@/hooks/useTheme';

const ISSUE_TYPES = ['App Crash / Bug', 'Portal Mismatch', 'UI / Theme Glitch', 'Accesibility', 'Feature Request', 'Other'];

export default function EmailModal({ visible, onClose, defaultIssueType = ISSUE_TYPES[0] }) {
  const { theme } = useTheme();
  const [issueType, setIssueType] = useState(defaultIssueType);
  const [description, setDescription] = useState('');
  const [studentDetails, setStudentDetails] = useState({ name: '', rollNo: '' });
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!visible) return;
    setIssueType(defaultIssueType);
    setErrorMsg('');
    AsyncStorage.getItem('BASIC_DETAILS')
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        setStudentDetails({ name: parsed?.name || '', rollNo: parsed?.rollNo || '' });
      })
      .catch(() => {});
  }, [visible, defaultIssueType]);

  const handleSelectType = (type) => {
    Keyboard.dismiss();
    setIssueType(type);
    AccessibilityInfo.announceForAccessibility(`Selected issue type: ${type}`);
  };

  const handleReport = () => {
    Keyboard.dismiss();
    if (!description.trim()) {
      const msg = 'Please describe the issue or feedback before reporting.';
      setErrorMsg(msg);
      AccessibilityInfo.announceForAccessibility(msg);
      return;
    }

    setErrorMsg('');
    const subject = `ArsdSaathi Report - ${issueType}`;
    const body = `Issue Type: ${issueType}\nName: ${studentDetails.name}\nRoll Number: ${studentDetails.rollNo}\nIssue/Feedback:\n${description.trim()}\n\nScreenshots: (Attach if applicable)`;
    Linking.openURL(`mailto:${HELP_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);
    setDescription('');
    onClose?.();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.backdrop, { backgroundColor: theme.modalOverlay || 'rgba(0,0,0,0.5)' }]}>
        <View style={[styles.modal, { backgroundColor: theme.background, borderColor: theme.separator }]} accessibilityViewIsModal={true}>
          <View style={[styles.header, { borderBottomColor: theme.separator }]}>
            <View style={styles.headerTopRow}>
              <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">Report An Issue</Text>
              <TouchableOpacity onPress={onClose} style={styles.closeButton} accessibilityRole="button" accessibilityLabel="Close report issue window" accessibilityHint="Closes this dialog and returns to the previous screen">
                <Ionicons name="close" size={24} color={theme.text} importantForAccessibility="no" />
              </TouchableOpacity>
            </View>
            <Text style={[styles.disclaimerText, { color: theme.secondary }]}>
              ArsdSaathi is not resposible for any kind of portal or website data. This email is solely for issues related to this app.
            </Text>
          </View>

          <ScrollView style={styles.scrollView} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Text style={[styles.label, { color: theme.text }]} nativeID="issueTypeLabel">Issue Type</Text>
            <View style={styles.chipGroup} accessibilityRole="radiogroup" accessibilityLabelledBy="issueTypeLabel">
              {ISSUE_TYPES.map((item) => {
                const selected = item === issueType;
                return (
                  <TouchableOpacity
                    key={item}
                    onPress={() => handleSelectType(item)}
                    activeOpacity={0.75}
                    style={[styles.chip, selected ? { backgroundColor: theme.primary, borderColor: theme.primary } : { backgroundColor: theme.card, borderColor: theme.text }]}
                    accessibilityRole="radio"
                    accessibilityLabel={item}
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.chipText, { color: selected ? theme.card : theme.text }]} importantForAccessibility="no">{item}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: theme.text, marginTop: 16 }]} nativeID="issueDescLabel">Issue / Feedback Details</Text>
            <TextInput
              value={description}
              onChangeText={(text) => {
                setDescription(text);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="Describe what happened or share your suggestion..."
              placeholderTextColor={theme.secondary}
              multiline
              textAlignVertical="top"
              style={[styles.textArea, { backgroundColor: theme.card, color: theme.text, borderColor: errorMsg ? theme.error : theme.text }]}
              accessibilityLabel="Issue or feedback details"
              accessibilityLabelledBy="issueDescLabel"
              accessibilityHint="Enter a description of the issue you are reporting"
            />

            {errorMsg ? (
              <Text style={[styles.errorText, { color: theme.error || '#D9534F' }]} accessibilityLiveRegion="assertive" accessibilityRole="alert">{errorMsg}</Text>
            ) : null}

            <Text style={[styles.helperNote, { color: theme.secondary }]}>
              You can attach screenshots directly in your email app after tapping Report.
            </Text>
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={[styles.reportButton, { backgroundColor: theme.primary }]} activeOpacity={0.8} onPress={handleReport} accessibilityRole="button" accessibilityLabel="Report issue via email" accessibilityHint="Opens your email app with the selected issue type and description pre-filled">
              <Ionicons name="mail-outline" size={19} color={theme.card} style={{ marginRight: 8 }} importantForAccessibility="no" />
              <Text style={[styles.reportButtonText, { color: theme.card }]} importantForAccessibility="no">REPORT</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 14 },
  modal: { width: '100%', maxWidth: 620, maxHeight: '90%', borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  header: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12, borderBottomWidth: 1 },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flex: 1, fontSize: 18, fontWeight: '800' },
  closeButton: { width: 40, height: 40, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  disclaimerText: { fontSize: 11, textAlign: 'justify' },
  scrollView: { flexGrow: 0 },
  content: { paddingHorizontal: 20, paddingVertical: 16 },
  label: { fontSize: 14, fontWeight: '700', marginBottom: 8 },
  chipGroup: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 9, paddingHorizontal: 13, borderRadius: 20, borderWidth: 0.5, minHeight: 38, justifyContent: 'center' },
  chipText: { fontSize: 13.5, fontWeight: '600' },
  textArea: { minHeight: 110, borderRadius: 12, borderWidth: 0.5, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, lineHeight: 21 },
  errorText: { fontSize: 13, fontWeight: '600', marginTop: 6 },
  helperNote: { fontSize: 12.5, lineHeight: 18, marginTop: 10 },
  footer: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 14 },
  reportButton: { flexDirection: 'row', width: '100%', minHeight: 48, paddingVertical: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  reportButtonText: { fontSize: 16, fontWeight: '700' },
});
