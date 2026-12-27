import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useTheme } from '@/hooks/useTheme';

const toRawGithubUrl = (url) =>
  url.trim().replace(
    /^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/([^/]+)\//,
    'https://raw.githubusercontent.com/$1/$2/'
  );

const parseMarkdown = (markdown) =>
  markdown
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      if (/^#{1,6}\s/.test(line)) {
        return { type: 'heading', text: line.replace(/^#{1,6}\s+/, ''), key: index };
      }
      if (/^[-*]\s/.test(line)) {
        return { type: 'bullet', text: line.replace(/^[-*]\s+/, ''), key: index };
      }
      return { type: 'paragraph', text: line, key: index };
    });

const stripInlineMarkdown = (text) =>
  text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

export default function LegalPolicyModal({ visible, onClose, title, url, cacheKey }) {
  const { theme } = useTheme();
  const [content, setContent] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isShowingCachedCopy, setIsShowingCachedCopy] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!visible) return undefined;

    let isActive = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    const loadPolicy = async () => {
      setIsLoading(true);
      setError('');
      setContent('');
      setIsShowingCachedCopy(false);

      try {
        const cachedContent = await AsyncStorage.getItem(cacheKey);
        if (isActive && cachedContent) {
          setContent(cachedContent);
          setIsShowingCachedCopy(true);
        }
      } catch (cacheError) {
        console.warn(`Failed to load cached ${title}:`, cacheError);
      }

      try {
        if (!url || typeof url !== 'string') {
          throw new Error('The policy link is not available.');
        }
        const policyUrl = toRawGithubUrl(url);
        if (!policyUrl.startsWith('https://')) {
          throw new Error('The policy link must use HTTPS.');
        }

        const response = await fetch(policyUrl, { signal: controller.signal });
        if (!response.ok) throw new Error(`The policy could not be loaded (HTTP ${response.status}).`);

        const latestContent = (await response.text()).trim();
        if (!latestContent) throw new Error('The policy document is empty.');

        if (!isActive) return;
        setContent(latestContent);
        setIsShowingCachedCopy(false);
        try {
          await AsyncStorage.setItem(cacheKey, latestContent);
        } catch (cacheError) {
          console.warn(`Failed to cache ${title}:`, cacheError);
        }
      } catch (fetchError) {
        if (!isActive) return;
        setError(
          fetchError.name === 'AbortError'
            ? 'Loading the policy timed out. Check your connection and try again.'
            : fetchError.message || 'The policy could not be loaded.'
        );
      } finally {
        if (isActive) setIsLoading(false);
      }
    };

    loadPolicy();
    return () => {
      isActive = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [visible, url, cacheKey, retryCount, title]);

  const blocks = content ? parseMarkdown(content) : [];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: theme.modalOverlay }]}>
        <View style={[styles.modal, { backgroundColor: theme.background, borderColor: theme.separator }]}>
          <View style={[styles.header, { borderBottomColor: theme.separator }]}>
            <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
              {title}
            </Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel={`Close ${title}`}
            >
              <Ionicons name="close" size={24} color={theme.text} />
            </TouchableOpacity>
          </View>

          {isLoading && !content ? (
            <View style={styles.stateContainer}>
              <ActivityIndicator size="large" color={theme.primary} />
              <Text style={[styles.stateText, { color: theme.secondary }]}>Loading policy...</Text>
            </View>
          ) : error && !content ? (
            <View style={styles.stateContainer}>
              <Ionicons name="alert-circle-outline" size={32} color={theme.error} />
              <Text style={[styles.errorText, { color: theme.text }]}>{error}</Text>
              <TouchableOpacity
                onPress={() => setRetryCount((count) => count + 1)}
                style={[styles.retryButton, { backgroundColor: theme.primary }]}
                accessibilityRole="button"
              >
                <Text style={[styles.retryText, { color: theme.background }]}>Try again</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {error ? (
                <View style={[styles.fallbackNotice, { backgroundColor: theme.card }]}>
                  <Text style={[styles.fallbackText, { color: theme.secondary }]}>
                    Showing the saved copy. Could not refresh: {error}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setRetryCount((count) => count + 1)}
                    accessibilityRole="button"
                    accessibilityLabel="Retry loading policy"
                  >
                    <Ionicons name="refresh" size={19} color={theme.primary} />
                  </TouchableOpacity>
                </View>
              ) : isLoading && isShowingCachedCopy ? (
                <Text style={[styles.fallbackText, { color: theme.secondary, padding: 10 }]}>
                  Checking for the latest policy...
                </Text>
              ) : null}
              <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                {blocks.map((block) => (
                  <Text
                    key={block.key}
                    style={[
                      block.type === 'heading' ? styles.sectionHeading : styles.body,
                      block.type === 'bullet' && styles.bullet,
                      { color: block.type === 'heading' ? theme.text : theme.secondary },
                    ]}
                  >
                    {block.type === 'bullet' ? '\u2022  ' : ''}
                    {stripInlineMarkdown(block.text)}
                  </Text>
                ))}
              </ScrollView>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 14 },
  modal: { width: '100%', maxWidth: 620, maxHeight: '90%', borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 10, paddingVertical: 12, borderBottomWidth: 1 },
  title: { flex: 1, fontSize: 18, fontWeight: '800' },
  closeButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingVertical: 16 },
  sectionHeading: { fontSize: 17, lineHeight: 24, fontWeight: '700', marginTop: 16, marginBottom: 6 },
  body: { fontSize: 14, lineHeight: 22, marginBottom: 9 },
  bullet: { paddingLeft: 6 },
  stateContainer: { minHeight: 220, padding: 24, alignItems: 'center', justifyContent: 'center' },
  stateText: { marginTop: 12, fontSize: 14 },
  errorText: { fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 12, marginBottom: 18 },
  retryButton: { paddingHorizontal: 22, paddingVertical: 11, borderRadius: 10 },
  retryText: { fontSize: 14, fontWeight: '700' },
  fallbackNotice: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 10 },
  fallbackText: { flex: 1, fontSize: 12, lineHeight: 18 },
});
