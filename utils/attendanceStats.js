export const ATTENDANCE_TARGET = 67;

const ATTENDED_KEYS = ['Final Lect. Attended', 'LECT_ATTD', 'Lecture Attended'];
const HELD_KEYS = ['Final Lect. Held', 'LECT_HELD', 'Lecture Delivered'];

const parseCount = (value) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

const parsePercentage = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number.parseFloat(String(value).replace('%', '').trim());
  return Number.isFinite(parsed) ? parsed : null;
};

const getFirstValue = (row, keys) => {
  for (const key of keys) {
    if (row?.[key] !== undefined && row[key] !== null && row[key] !== '') {
      return row[key];
    }
  }
  return 0;
};

export const parseAttendanceRow = (row) => ({
  month: row?.MONTH || row?.Month || row?.month || 'Unknown',
  attended: parseCount(getFirstValue(row, ATTENDED_KEYS)),
  held: parseCount(getFirstValue(row, HELD_KEYS)),
});

export const summarizeAttendanceRows = (rows) => {
  const monthly = Array.isArray(rows) ? rows.map(parseAttendanceRow) : [];
  const attended = monthly.reduce((total, row) => total + row.attended, 0);
  const held = monthly.reduce((total, row) => total + row.held, 0);

  return {
    attended,
    held,
    percentage: held > 0 ? (attended / held) * 100 : null,
    hasRows: held > 0,
    monthly,
  };
};

const combineAttendanceStats = (...stats) => {
  const attended = stats.reduce((total, stat) => total + stat.attended, 0);
  const held = stats.reduce((total, stat) => total + stat.held, 0);

  return {
    attended,
    held,
    percentage: held > 0 ? (attended / held) * 100 : null,
  };
};

const addPortalComparison = (stats, portalValue) => {
  const portalPercentage = parsePercentage(portalValue);
  return {
    ...stats,
    calculatedPercentage: stats.percentage,
    portalPercentage,
    percentage: stats.percentage ?? portalPercentage,
    source: stats.percentage === null && portalPercentage !== null ? 'portal' : 'monthly',
    differsFromPortal:
      stats.percentage !== null &&
      portalPercentage !== null &&
      Math.abs(stats.percentage - portalPercentage) >= 0.5,
  };
};

export const getAttendanceStats = (data) => {
  const theoryData = data?.theory || {};
  const practicalData = data?.practical || data?.tutorial || {};
  const subjects = [...new Set([...Object.keys(theoryData), ...Object.keys(practicalData)])];

  const subjectStats = subjects.map((subject) => {
    const theory = summarizeAttendanceRows(theoryData[subject]);
    const practical = summarizeAttendanceRows(practicalData[subject]);

    return {
      subject,
      theory,
      practical,
      combined: combineAttendanceStats(theory, practical),
    };
  });

  const theoryRows = summarizeAttendanceRows(subjects.flatMap((subject) =>
    Array.isArray(theoryData[subject]) ? theoryData[subject] : []
  ));
  const practicalRows = summarizeAttendanceRows(subjects.flatMap((subject) =>
    Array.isArray(practicalData[subject]) ? practicalData[subject] : []
  ));
  const theory = addPortalComparison(theoryRows, data?.theory_percentage);
  const practical = addPortalComparison(practicalRows, data?.practical_percentage);
  const combined = combineAttendanceStats(theoryRows, practicalRows);

  return {
    subjects: subjectStats,
    theory,
    practical,
    combined,
    portalComparisons: [
      { label: 'Theory', ...theory },
      { label: 'Practical', ...practical },
    ],
  };
};

export const getAttendanceStatus = (percentage) => {
  if (percentage === null || percentage === undefined || !Number.isFinite(Number(percentage))) {
    return { key: 'unavailable', label: 'No data' };
  }
  if (percentage >= 75) return { key: 'safe', label: 'Safe' };
  if (percentage >= ATTENDANCE_TARGET) return { key: 'warning', label: 'Warning' };
  return { key: 'danger', label: 'Danger' };
};

export const getAttendanceMargin = (attended, held, targetPercentage = ATTENDANCE_TARGET) => {
  if (held <= 0) return { type: 'unavailable', count: null };

  const target = targetPercentage / 100;
  if (attended / held >= target) {
    const canMiss = Math.max(0, Math.floor((attended - target * held + 1e-9) / target));
    return { type: 'canMiss', count: canMiss };
  }

  const needed = Math.ceil((target * held - attended) / (1 - target) - 1e-9);
  return { type: 'needToAttend', count: Math.max(0, needed) };
};
