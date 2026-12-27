import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { getAttendanceStatus } from '@/utils/attendanceStats';
import { useTheme } from '@/hooks/useTheme';

const RING_SIZE = 112;
const RING_STROKE = 10;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const getStatusColor = (key, theme, isDark) => {
  if (key === 'safe') return theme.success;
  if (key === 'warning') return isDark ? '#FBBF24' : '#B45309';
  if (key === 'danger') return theme.error;
  return theme.secondary;
};

const formatPercentage = (percentage) =>
  percentage === null || percentage === undefined ? '--' : `${percentage.toFixed(1)}%`;

export default function AttendanceSummaryCard({ stats }) {
  const { theme, isDark } = useTheme();
  const percentage = stats.combined.percentage;
  const status = getAttendanceStatus(percentage);
  const statusColor = getStatusColor(status.key, theme, isDark);
  const progress = percentage === null ? 0 : Math.min(Math.max(percentage, 0), 100) / 100;
  const offset = RING_CIRCUMFERENCE * (1 - progress);
  const comparisons = stats.portalComparisons.filter((item) => item.portalPercentage !== null);
  const notes = comparisons
    .filter((item) => !item.hasRows || item.differsFromPortal)
    .map((item) => {
      if (!item.hasRows) return `${item.label} monthly records unavailable; portal reports ${item.portalPercentage.toFixed(1)}%.`;
      return `${item.label}: monthly total ${item.calculatedPercentage.toFixed(1)}%, portal reports ${item.portalPercentage.toFixed(1)}%.`;
    });

  return (
    <View
      style={[styles.card, { backgroundColor: theme.card, borderColor: theme.borderColor || theme.separator }]}
      accessible
      accessibilityRole="summary"
      accessibilityLabel={
        percentage === null
          ? `Overall attendance percentage unavailable. ${stats.combined.attended} attended out of ${stats.combined.held} recorded classes.`
          : `Overall attendance ${percentage.toFixed(1)} percent. Attended ${stats.combined.attended} out of ${stats.combined.held} classes. Status: ${status.label}.`
      }
    >
      <View style={styles.mainRow}>
        <View
          style={styles.ringContainer}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: percentage ?? 0 }}
          accessibilityLabel={`Overall attendance ${formatPercentage(percentage)}`}
        >
          <Svg width={RING_SIZE} height={RING_SIZE} viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={theme.separator}
              strokeWidth={RING_STROKE}
              fill="none"
            />
            {percentage !== null && (
              <Circle
                cx={RING_SIZE / 2}
                cy={RING_SIZE / 2}
                r={RING_RADIUS}
                stroke={statusColor}
                strokeWidth={RING_STROKE}
                strokeDasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE}`}
                strokeDashoffset={offset}
                strokeLinecap="round"
                fill="none"
                rotation={-90}
                originX={RING_SIZE / 2}
                originY={RING_SIZE / 2}
              />
            )}
          </Svg>
          <View style={styles.ringText}>
            <Text style={[styles.percentage, { color: theme.text }]}>{formatPercentage(percentage)}</Text>
            <Text style={[styles.ringCaption, { color: theme.secondary }]}>overall</Text>
          </View>
        </View>

        <View style={styles.summary}>
          <Text style={[styles.heading, { color: theme.text }]}>Your attendance</Text>
          <View style={[styles.badge, { backgroundColor: `${statusColor}20` }]}>
            <View style={[styles.badgeDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.badgeText, { color: statusColor }]}>{status.label}</Text>
          </View>
          <Text style={[styles.counts, { color: theme.secondary }]}>
            {percentage === null
              ? 'Monthly class totals unavailable'
              : `${stats.combined.attended} attended / ${stats.combined.held} total classes`}
          </Text>
          {percentage === null && (
            <Text style={[styles.unavailable, { color: theme.secondary }]}>
              Monthly class totals are unavailable.
            </Text>
          )}
        </View>
      </View>

      {notes.length > 0 && (
        <View style={[styles.noteContainer, { borderTopColor: theme.separator }]}>
          {notes.map((note) => (
            <Text key={note} style={[styles.note, { color: theme.secondary }]}>{note}</Text>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, padding: 16, marginBottom: 18 },
  mainRow: { flexDirection: 'row', alignItems: 'center' },
  ringContainer: { width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center' },
  ringText: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  percentage: { fontSize: 22, fontWeight: '800' },
  ringCaption: { fontSize: 11, fontWeight: '600', marginTop: 1 },
  summary: { flex: 1, paddingLeft: 16, alignItems: 'flex-start' },
  heading: { fontSize: 18, fontWeight: '800', marginBottom: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 8 },
  badgeDot: { width: 7, height: 7, borderRadius: 4, marginRight: 6 },
  badgeText: { fontSize: 12, fontWeight: '800' },
  counts: { fontSize: 13, lineHeight: 19, fontWeight: '600' },
  unavailable: { fontSize: 12, lineHeight: 17, marginTop: 5 },
  noteContainer: { borderTopWidth: 1, marginTop: 12, paddingTop: 9, gap: 5 },
  note: { fontSize: 12, lineHeight: 17 },
});
