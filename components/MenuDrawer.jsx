import { View, TouchableOpacity, Modal, TouchableWithoutFeedback, StyleSheet, Text } from 'react-native'
import { useState } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Animatable from 'react-native-animatable';

export default function MenuDrawer({ actions, theme, navigation }) {
  const [isOpen, setIsOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(insets.bottom + 20, 40);

  return (
    <>
      {!isOpen && (
        <View style={[styles.fabContainer, { bottom: bottomPadding }]}>
          <TouchableOpacity
            style={[styles.fabMain, { backgroundColor: theme.primary, shadowColor: theme.primary }]}
            activeOpacity={0.8}
            onPress={() => setIsOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Quick actions menu"
            accessibilityState={{ expanded: false }}
          >
            <Ionicons name="ellipsis-vertical" size={30} color={theme.background} importantForAccessibility="no" />
          </TouchableOpacity>
        </View>
      )}

      <Modal
        visible={isOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setIsOpen(false)}
        accessibilityViewIsModal={true}
      >
        <View style={[styles.fabModalBackdrop, { backgroundColor: theme.modalOverlay || 'rgba(0, 0, 0, 0.55)' }]}>
          <TouchableWithoutFeedback
            onPress={() => setIsOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Close menu"
          >
            <View style={StyleSheet.absoluteFill} />
          </TouchableWithoutFeedback>

          <View style={[styles.fabContainer, { bottom: bottomPadding }]} pointerEvents="box-none">
            <Animatable.View animation="fadeInUp" duration={200} useNativeDriver style={styles.fabActionsContainer}>
              {actions.map((action) => (
                <TouchableOpacity
                  key={action.navigate}
                  style={styles.fabActionRow}
                  activeOpacity={0.6}
                  onPress={() => {
                    setIsOpen(false);
                    navigation.navigate(action.navigate);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Navigate to ${action.text}`}
                >
                  <View style={[styles.fabLabel, { backgroundColor: theme.card }]} importantForAccessibility="no-hide-descendants">
                    <Text style={[styles.fabLabelText, { color: theme.text }]}>{action.text}</Text>
                  </View>
                  <View style={[styles.fabMiniIcon, { backgroundColor: theme.card }]} importantForAccessibility="no-hide-descendants">
                    <Ionicons name={action.icon || 'ellipse'} size={20} color={theme.primary} />
                  </View>
                </TouchableOpacity>
              ))}
            </Animatable.View>

            <TouchableOpacity
              style={[styles.fabMain, { backgroundColor: theme.primary, shadowColor: theme.primary }]}
              activeOpacity={0.8}
              onPress={() => setIsOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Close quick actions menu"
              accessibilityState={{ expanded: true }}
            >
              <View style={{ transform: [{ rotate: '90deg' }] }} importantForAccessibility="no-hide-descendants">
                <Ionicons name="ellipsis-vertical" size={30} color={theme.background} />
              </View>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  fabModalBackdrop: { flex: 1 },
  fabContainer: { position: 'absolute', right: 20, alignItems: 'flex-end', zIndex: 9 },
  fabActionsContainer: { marginBottom: 15, alignItems: 'flex-end', gap: 12 },
  fabActionRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fabLabel: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
  fabLabelText: { fontSize: 14, fontWeight: '700' },
  fabMiniIcon: { width: 40, height: 40, borderRadius: 22, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
  fabMain: { width: 50, height: 50, borderRadius: 30, justifyContent: 'center', alignItems: 'center', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 6 },
})
