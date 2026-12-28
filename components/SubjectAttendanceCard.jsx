import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { getAttendanceMargin, getAttendanceStatus } from '@/utils/attendanceStats';
import { useTheme } from '@/hooks/useTheme';

const getStatusColor = (key, theme, isDark) => {
  if (key === 'safe') return isDark ? '#4ADE80' : '#15803D';
  if (key === 'warning') return isDark ? '#FBBF24' : '#92400E';
  if (key === 'danger') return isDark ? '#F87171' : '#B91C1C';
  return theme.secondary;
};

const formatPercentage = (percentage) =>
  percentage === null || percentage === undefined ? '--' : `${percentage.toFixed(1)}%`;

const getMarginLabel = (stats) => {
  const margin = getAttendanceMargin(stats.attended, stats.held);
  if (margin.type === 'unavailable') return 'Monthly class counts unavailable';
  if (margin.type === 'canMiss') {
    return margin.count > 0
      ? `Can miss ${margin.count} ${margin.count === 1 ? 'class' : 'classes'} at 67%`
      : 'At 67%; avoid missing the next class';
  }
  return `Attend ${margin.count} more ${margin.count === 1 ? 'class' : 'classes'} to reach 67%`;
};

const buildMonthlyRows = (theory, practical) => {
  const months = new Map();
  const addRows = (rows, type) => {
    rows.forEach((row) => {
      const month = row.month;
      const data = months.get(month) || {
        month,
        theoryHeld: null,
        theoryAttended: null,
        practicalHeld: null,
        practicalAttended: null,
      };
      data[`${type}Held`] = row.held;
      data[`${type}Attended`] = row.attended;
      months.set(month, data);
    });
  };

  addRows(theory.monthly, 'theory');
  addRows(practical.monthly, 'practical');
  return [...months.values()];
};

const formatCountPair = (stats) =>
  stats.held > 0 ? `${stats.attended} / ${stats.held}` : 'No records';

function MonthlyBreakdown({ rows, theme }) {
  const getRowAccessibilityLabel = (row, isHeader) => {
    if (isHeader) return 'Monthly attendance table header';
    const [month, theoryTotal, theoryAttended, practicalTotal, practicalAttended] = row;
    let label = `${month}. `;
    if (theoryTotal !== '-') label += `Theory: attended ${theoryAttended} out of ${theoryTotal}. `;
    if (practicalTotal !== '-') label += `Practical: attended ${practicalAttended} out of ${practicalTotal}.`;
    return label;
  };

  const grid = [
    ['Month', 'Theory total', 'Theory attended', 'Practical total', 'Practical attended'],
    ...rows.map((row) => [
      row.month,
      row.theoryHeld ?? '-',
      row.theoryAttended ?? '-',
      row.practicalHeld ?? '-',
      row.practicalAttended ?? '-',
    ]),
  ];

  return (
    <View style={[styles.table, { borderColor: theme.separator }]}>
      <View>
        {grid.map((row, rowIndex) => (
          <View
            key={`monthly-month-row-${rowIndex}`}
            style={[styles.tableRow, { backgroundColor: rowIndex === 0 ? theme.primary + '18' : theme.background }]}
            accessible
            accessibilityLabel={getRowAccessibilityLabel(row, rowIndex === 0)}
          >
            <View
              style={[styles.tableCell, styles.monthTableCell, { borderColor: theme.separator }]}
              importantForAccessibility="no-hide-descendants"
            >
              <Text
                style={[
                  styles.tableText,
                  { color: rowIndex === 0 ? theme.text : theme.secondary },
                  rowIndex === 0 && styles.tableHeaderText,
                  styles.monthCell,
                ]}
                numberOfLines={1}
              >
                {row[0]}
              </Text>
            </View>
          </View>
        ))}
      </View>
      <ScrollView style={styles.numericScroll} horizontal showsHorizontalScrollIndicator>
        <View style={styles.numericTable}>
          {grid.map((row, rowIndex) => (
            <View
              key={`monthly-numeric-row-${rowIndex}`}
              style={[styles.tableRow, { backgroundColor: rowIndex === 0 ? theme.primary + '18' : theme.background }]}
              importantForAccessibility="no-hide-descendants"
            >
              {row.slice(1).map((cell, cellIndex) => (
                <View
                  key={`monthly-cell-${rowIndex}-${cellIndex + 1}`}
                  style={[styles.tableCell, { borderColor: theme.separator }]}
                >
                  <Text
                    style={[
                      styles.tableText,
                      { color: rowIndex === 0 ? theme.text : theme.secondary },
                      rowIndex === 0 && styles.tableHeaderText,
                    ]}
                    numberOfLines={1}
                  >
                    {cell}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function BreakdownStat({ label, stats, theme }) {
  return (
    <View style={[styles.breakdownItem, { backgroundColor: theme.background }]}>
      <Text style={[styles.breakdownLabel, { color: theme.secondary }]}>{label}</Text>
      <Text style={[styles.breakdownValue, { color: theme.text }]}>{formatCountPair(stats)}</Text>
      <Text style={[styles.breakdownPercentage, { color: theme.primary }]}>{formatPercentage(stats.percentage)}</Text>
    </View>
  );
}

export default function SubjectAttendanceCard({ stats }) {
  const { theme, isDark } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const percentage = stats.combined.percentage;
  const status = getAttendanceStatus(percentage);
  const color = getStatusColor(status.key, theme, isDark);
  const progress = percentage === null ? 0 : Math.min(Math.max(percentage, 0), 100);
  const monthlyRows = useMemo(
    () => buildMonthlyRows(stats.theory, stats.practical),
    [stats.theory, stats.practical]
  );

  return (
    <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.borderColor || theme.separator }]}>
      <TouchableOpacity
        style={styles.cardHeader}
        onPress={() => setExpanded((value) => !value)}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${stats.subject}, ${formatPercentage(percentage)} attendance, ${status.label}. ${getMarginLabel(stats.combined)}.`}
        accessibilityHint={expanded ? 'Hides theory, practical, and monthly details' : 'Shows theory, practical, and monthly details'}
      >
        <Text style={[styles.subject, { color: theme.text }]}>{stats.subject}</Text>
        <View style={styles.percentageRow}>
          <Text style={[styles.percentage, { color }]}>{formatPercentage(percentage)}</Text>
        </View>
        <View
          style={[styles.progressTrack, { backgroundColor: theme.separator }]}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: progress }}
          accessibilityLabel={`${stats.subject} attendance`}
        >
          <View style={[styles.progressFill, { width: `${progress}%`, backgroundColor: color }]} />
        </View>
        <View style={styles.marginRow}>
          <Text style={[styles.marginText, { color: status.key === 'danger' ? color : theme.secondary }]}>
            {getMarginLabel(stats.combined)}
          </Text>
          <Ionicons
            name={expanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color={theme.secondary}
            style={styles.chevron}
          />
        </View>
      </TouchableOpacity>

      {expanded && (
        <View style={[styles.expanded, { borderTopColor: theme.separator }]}>
          <View style={styles.breakdownRow}>
            <BreakdownStat label="Theory" stats={stats.theory} theme={theme} />
            <BreakdownStat label="Practical" stats={stats.practical} theme={theme} />
          </View>
          {monthlyRows.length > 0 ? (
            <>
              <Text style={[styles.monthlyTitle, { color: theme.text }]}>Monthly breakdown</Text>
              <MonthlyBreakdown rows={monthlyRows} theme={theme} />
            </>
          ) : (
            <Text style={[styles.noMonthlyData, { color: theme.secondary }]}>
              No monthly attendance rows are available for this subject.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, marginBottom: 12, overflow: 'hidden' },
  cardHeader: { padding: 14 },
  subject: { minWidth: 0, flexShrink: 1, fontSize: 16, lineHeight: 21, fontWeight: '700' },
  percentageRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', marginTop: 5, marginBottom: 5 },
  percentage: { fontSize: 20, fontWeight: '800', flexShrink: 1 },
  progressTrack: { height: 6, width: '100%', minWidth: 0, borderRadius: 5, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 5 },
  marginRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 5, gap: 8 },
  marginText: { flex: 1, minWidth: 0, flexShrink: 1, fontSize: 11, lineHeight: 16, fontWeight: '600' },
  chevron: { flexShrink: 0, marginTop: 1 },
  expanded: { borderTopWidth: 1, paddingHorizontal: 14, paddingBottom: 14 },
  breakdownRow: { flexDirection: 'row', gap: 10, paddingTop: 12 },
  breakdownItem: { flex: 1, borderRadius: 10, padding: 10 },
  breakdownLabel: { fontSize: 12, fontWeight: '700', marginBottom: 5 },
  breakdownValue: { fontSize: 14, fontWeight: '700' },
  breakdownPercentage: { fontSize: 12, fontWeight: '700', marginTop: 3 },
  monthlyTitle: { fontSize: 13, fontWeight: '700', marginTop: 14, marginBottom: 8 },
  table: { width: '100%', flexDirection: 'row', borderWidth: 1, borderRadius: 8, overflow: 'hidden' },
  numericScroll: { flex: 1 },
  numericTable: { width: 376 },
  tableRow: { flexDirection: 'row' },
  tableCell: { width: 94, paddingVertical: 8, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center', borderRightWidth: 1 },
  monthTableCell: { width: 88 },
  tableText: { fontSize: 9, textAlign: 'center' },
  tableHeaderText: { fontWeight: '700' },
  monthCell: { fontWeight: '700' },
  noMonthlyData: { fontSize: 12, lineHeight: 18, marginTop: 14 },
});
