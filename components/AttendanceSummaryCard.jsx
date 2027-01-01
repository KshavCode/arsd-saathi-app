import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { getAttendanceStatus } from '@/utils/attendanceStats';
import { useTheme } from '@/hooks/useTheme';

const DONUT_SIZE = 64;
const DONUT_STROKE = 6;
const DONUT_RADIUS = (DONUT_SIZE - DONUT_STROKE) / 2;
const DONUT_CIRCUMFERENCE = 2 * Math.PI * DONUT_RADIUS;

const getStatusColor = (key, theme, isDark) => {
  if (key === 'safe') return isDark ? '#4ADE80' : '#15803D';
  if (key === 'warning') return isDark ? '#FBBF24' : '#92400E';
  if (key === 'danger') return isDark ? '#F87171' : '#B91C1C';
  return theme.secondary;
};

const formatPercentage = (percentage) =>
  percentage === null || percentage === undefined ? '--' : `${percentage.toFixed(1)}%`;

const formatCountPair = (stats) =>
  stats.held > 0 ? `${stats.attended} / ${stats.held} classes` : 'No records';

function AttendanceDonut({ label, stats, theme, isDark }) {
  const percentage = stats.percentage;
  const status = getAttendanceStatus(percentage);
  const color = getStatusColor(status.key, theme, isDark);
  const progress = percentage === null ? 0 : Math.min(Math.max(percentage, 0), 100) / 100;
  const offset = DONUT_CIRCUMFERENCE * (1 - progress);

  return (
    <View style={styles.chartGroup}>
      <Text style={[styles.chartLabel, { color: theme.text }]}>{label}</Text>
      <View
        style={styles.donutContainer}
        accessible
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: percentage ?? 0 }}
        accessibilityLabel={`${label} attendance ${formatPercentage(percentage)}. ${formatCountPair(stats)}.`}
      >
        <Svg width={DONUT_SIZE} height={DONUT_SIZE} viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`}>
          <Circle
            cx={DONUT_SIZE / 2}
            cy={DONUT_SIZE / 2}
            r={DONUT_RADIUS}
            stroke={theme.separator}
            strokeWidth={DONUT_STROKE}
            fill="none"
          />
          {percentage !== null && (
            <Circle
              cx={DONUT_SIZE / 2}
              cy={DONUT_SIZE / 2}
              r={DONUT_RADIUS}
              stroke={color}
              strokeWidth={DONUT_STROKE}
              strokeDasharray={`${DONUT_CIRCUMFERENCE} ${DONUT_CIRCUMFERENCE}`}
              strokeDashoffset={offset}
              strokeLinecap="round"
              fill="none"
              rotation={-90}
              originX={DONUT_SIZE / 2}
              originY={DONUT_SIZE / 2}
            />
          )}
        </Svg>
        <View style={styles.donutText}>
          <Text style={[styles.donutPercentage, { color }]}>{formatPercentage(percentage)}</Text>
        </View>
      </View>
      <Text style={[styles.chartCounts, { color: theme.secondary }]}>{formatCountPair(stats)}</Text>
    </View>
  );
}

export default function AttendanceSummaryCard({ stats }) {
  const { theme, isDark } = useTheme();
  const comparisons = stats.portalComparisons.filter((item) => item.portalPercentage !== null);
  const notes = comparisons
    .filter((item) => item.differsFromPortal || (item.label === 'Theory' && !item.hasRows))
    .map((item) => {
      if (!item.hasRows) return `${item.label} monthly records unavailable; portal reports ${item.portalPercentage.toFixed(1)}%.`;
      return `${item.label}: monthly total ${item.calculatedPercentage.toFixed(1)}%, portal reports ${item.portalPercentage.toFixed(1)}%.`;
    });

  return (
    <View
      style={[styles.card, { backgroundColor: theme.card, borderColor: theme.borderColor || theme.separator }]}
      accessible
      accessibilityRole="summary"
      accessibilityLabel={`Attendance by type. Theory ${formatPercentage(stats.theory.percentage)}. Practical ${formatPercentage(stats.practical.percentage)}.`}
    >
      <View style={styles.chartRow}>
        <AttendanceDonut label="Theory" stats={stats.theory} theme={theme} isDark={isDark} />
        <AttendanceDonut label="Practical" stats={stats.practical} theme={theme} isDark={isDark} />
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
  card: { borderRadius: 18, borderWidth: 1, padding: 14, marginBottom: 18 },
  chartRow: { flexDirection: 'row', justifyContent: 'space-evenly', gap: 8 },
  chartGroup: { flex: 1, minWidth: 0, alignItems: 'center' },
  chartLabel: { fontSize: 13, fontWeight: '700', marginBottom: 4 },
  donutContainer: { width: DONUT_SIZE, height: DONUT_SIZE, alignItems: 'center', justifyContent: 'center' },
  donutText: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  donutPercentage: { fontSize: 10, fontWeight: '800' },
  chartCounts: { fontSize: 11, lineHeight: 15, fontWeight: '600', marginTop: 3, textAlign: 'center' },
  noteContainer: { borderTopWidth: 1, marginTop: 12, paddingTop: 9, gap: 5 },
  note: { fontSize: 12, lineHeight: 17 },
});
