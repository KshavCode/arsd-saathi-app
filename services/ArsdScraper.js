import { NOTICES_URL, REMOTE_MANIFEST_URL, WEBSITE_JSON_URL } from '@/constants/links';
import AsyncStorage from '@react-native-async-storage/async-storage';

const FALLBACK_CONFIG = {
  login: {
    path_match: 'login',
    fields: { roll_input: 'txtrollno', name_input: 'txtname', pass_input: 'txtpassword', submit_btn: 'btnsearch' },
  },
  basic_details: {
    path_match: 'STD_Basic_Details.aspx',
    fields: {
      enrollmentNumber: 'lbleno',
      name: 'lblname',
      rollNo: 'lblrollno',
      fatherName: 'lblfname',
      courseCode: 'lblcoursecode',
      courseName: 'lblcoursename',
      part: 'lblpart',
      sem: 'lblsem',
      mobile: 'lblmobileno',
      email: 'lblemail',
      address: 'lbladdress_local',
    },
  },
  mentor: { path_match: 'Mentor_Details.aspx', fields: { mentor: 'lblmentor_name' } },
  attendance: {
    path_match: 'Attendance_Report_Monthly.aspx',
    dropdown_id: 'ddlpapertype',
    search_btn_id: 'btnsearch',
    table_id: 'gvshow',
    percent_label_id: 'lbl_percentage',
    theory_val: "'TE'",
    practical_val: "'PE'",
  },
  faculty: { path_match: 'Check_Student_Faculty_Details.aspx', table_id: 'gvshow' },
};

const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const decodeHtml = (s = '') =>
  s
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

const stripTags = (html = '') => decodeHtml(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

const getAttr = (tag, attr) => {
  const m = tag.match(new RegExp(`\\b${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? decodeHtml(m[1] ?? m[2] ?? m[3] ?? '') : null;
};

const getTextById = (html, id) => {
  if (!html || !id) return '';
  const m = html.match(new RegExp(`<([a-z0-9]+)\\b[^>]*\\bid\\s*=\\s*["']${esc(id)}["'][^>]*>([\\s\\S]*?)<\\/\\1>`, 'i'));
  return m ? stripTags(m[2]) : '';
};

const getControlMeta = (html, id) => {
  const m = html.match(new RegExp(`<(?:input|select)\\b[^>]*\\bid\\s*=\\s*["']${esc(id)}["'][^>]*>`, 'i'));
  return m ? { name: getAttr(m[0], 'name') || id, value: getAttr(m[0], 'value') || '' } : { name: id, value: '' };
};

const resolveSelectOption = (html, selectId, rawVal) => {
  const m = html.match(new RegExp(`<select\\b[^>]*\\bid\\s*=\\s*["']${esc(selectId)}["'][^>]*>([\\s\\S]*?)<\\/select>`, 'i'));
  if (!m) return rawVal;
  const norm = parseInt(rawVal, 10).toString();
  const pad = rawVal.length < 2 ? `0${rawVal}` : rawVal;
  for (const opt of m[1].match(/<option\b[^>]*>/gi) || []) {
    const val = getAttr(opt, 'value');
    if (val === rawVal || val === norm || val === pad) return val;
  }
  return rawVal;
};

const serializeAspForm = (html, overrides = {}) => {
  const params = new URLSearchParams();
  for (const tag of html.match(/<input\b[^>]*>/gi) || []) {
    if (/\bdisabled\b/i.test(tag)) continue;
    const name = getAttr(tag, 'name');
    const type = (getAttr(tag, 'type') || 'text').toLowerCase();
    if (!name || ['submit', 'button', 'image', 'reset', 'file'].includes(type)) continue;
    if ((type === 'checkbox' || type === 'radio') && !/\bchecked\b/i.test(tag)) continue;
    params.set(name, getAttr(tag, 'value') ?? '');
  }
  for (const block of html.match(/<select\b[^>]*>[\s\S]*?<\/select>/gi) || []) {
    const open = block.match(/<select\b[^>]*>/i)?.[0] || '';
    if (/\bdisabled\b/i.test(open)) continue;
    const name = getAttr(open, 'name');
    if (!name) continue;
    const opts = block.match(/<option\b[^>]*>/gi) || [];
    const sel = opts.find((o) => /\bselected\b/i.test(o)) || opts[0];
    params.set(name, sel ? getAttr(sel, 'value') ?? '' : '');
  }
  Object.entries(overrides).forEach(([k, v]) => k && params.set(k, v));
  return params.toString();
};

const parseTableById = (html, tableId) => {
  const m = html.match(new RegExp(`<table\\b[^>]*\\bid\\s*=\\s*["']${esc(tableId)}["'][^>]*>([\\s\\S]*?)<\\/table>`, 'i'));
  if (!m) return [];
  const rows = m[1].match(/<tr\b[^>]*>[\s\S]*?<\/tr>/gi) || [];
  if (rows.length < 2) return [];
  const headers = (rows[0].match(/<th\b[^>]*>[\s\S]*?<\/th>/gi) || []).map(stripTags);
  if (!headers.length) return [];

  return rows.slice(1).reduce((acc, row) => {
    const cols = row.match(/<td\b[^>]*>[\s\S]*?<\/td>/gi) || [];
    if (cols.length) {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = stripTags(cols[i] || ''); });
      acc.push(obj);
    }
    return acc;
  }, []);
};

const parseAttendanceData = (html, cfg) => {
  if (getTextById(html, 'lblmsg').toLowerCase().includes('no record found')) return { data: {}, percent: '0' };
  const grouped = {};
  for (const row of parseTableById(html, cfg.table_id)) {
    const subKey = Object.keys(row).find((k) => k.toUpperCase().includes('PAPER_NAME') && row[k]);
    const subject = subKey ? row[subKey] : 'General';
    (grouped[subject] ||= []).push(row);
  }
  const rawPct = getTextById(html, cfg.percent_label_id);
  const percent = rawPct && Object.keys(grouped).length ? rawPct.split(':')[1]?.trim() || '0' : '0';
  return { data: grouped, percent };
};

const fetchHtml = async (url, options = {}) => {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'User-Agent': MOBILE_UA, ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) throw new Error(`Portal returned HTTP ${res.status}`);
  return { html: await res.text(), finalUrl: res.url || url };
};

const syncNoticesInBackground = () => fetchArsdNotices().catch(() => {});

const loadLinksAndConfig = async () => {
  const [[, cachedLinks], [, cachedConfig]] = await AsyncStorage.multiGet(['@website_links_cache', '@scraper_active_config']);
  let links = cachedLinks ? JSON.parse(cachedLinks) : null;
  let config = cachedConfig ? JSON.parse(cachedConfig) : FALLBACK_CONFIG;

  const refresh = Promise.all([
    fetch(`${WEBSITE_JSON_URL}?t=${Date.now()}`).then((r) => (r.ok ? r.json() : null)),
    fetch(REMOTE_MANIFEST_URL).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ])
    .then(async ([freshLinks, manifest]) => {
      const batch = [];
      if (freshLinks) {
        links = freshLinks;
        batch.push(['@website_links_cache', JSON.stringify(freshLinks)]);
      }
      const routes = manifest?.versions?.[String(manifest?.active_version)]?.routes;
      if (routes) {
        config = routes;
        batch.push(['@scraper_active_config', JSON.stringify(routes)]);
      }
      if (batch.length) await AsyncStorage.multiSet(batch);
    })
    .catch(() => {});

  if (!links) await refresh;
  if (!links?.STUDENT_PORTAL_URL) throw new Error('Unable to load portal configuration.');
  return { links, config };
};

export async function syncArsdPortal({ credentials, onProgress, onLoginSuccess }) {
  syncNoticesInBackground();
  onProgress?.('Connecting to ARSD Portal...');
  const { links, config } = await loadLinksAndConfig();

  const { html: loginHtml, finalUrl: loginPostUrl } = await fetchHtml(links.STUDENT_PORTAL_URL);
  const f = config.login.fields;
  const rollCtrl = getControlMeta(loginHtml, f.roll_input);
  const nameCtrl = getControlMeta(loginHtml, f.name_input);
  const passCtrl = getControlMeta(loginHtml, f.pass_input);
  const btnCtrl = getControlMeta(loginHtml, f.submit_btn);

  onProgress?.('Verifying credentials...');
  const { html: postHtml, finalUrl: afterUrl } = await fetchHtml(loginPostUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: serializeAspForm(loginHtml, {
      [rollCtrl.name]: credentials.rollNo.trim(),
      [nameCtrl.name]: credentials.name.trim(),
      [passCtrl.name]: credentials.passw,
      [btnCtrl.name]: btnCtrl.value || 'Search',
    }),
  });

  if (afterUrl.includes('Generate_Std_Password.aspx') || new RegExp(`id\\s*=\\s*["']${esc(f.roll_input)}["']`, 'i').test(postHtml)) {
    throw new Error(getTextById(postHtml, 'lblmsg') || getTextById(postHtml, 'lblerror') || 'Invalid Roll No., Full Name, or Password.');
  }

  const basicHtml = afterUrl.includes(config.basic_details.path_match)
    ? postHtml
    : (await fetchHtml(links.STUDENT_BASIC_DETAILS_URL)).html;

  const bf = config.basic_details.fields;
  const enrollmentNumber = getTextById(basicHtml, bf.enrollmentNumber);
  const portalRollNo = getTextById(basicHtml, bf.rollNo);
  if (!enrollmentNumber && !portalRollNo) {
    throw new Error('Invalid credentials or session expired. Please verify your details.');
  }

  onLoginSuccess?.();
  onProgress?.('Syncing attendance & faculty...');

  const basicProfile = {
    name: getTextById(basicHtml, bf.name) || credentials.name.trim(),
    rollNo: portalRollNo || credentials.rollNo.trim(),
    enrollmentNumber,
    fatherName: getTextById(basicHtml, bf.fatherName),
    course: [getTextById(basicHtml, bf.courseCode), getTextById(basicHtml, bf.courseName)].filter(Boolean).join(' - '),
    year: [getTextById(basicHtml, bf.part), getTextById(basicHtml, bf.sem) ? `Sem ${getTextById(basicHtml, bf.sem)}` : ''].filter(Boolean).join(' '),
    mobile: getTextById(basicHtml, bf.mobile),
    email: getTextById(basicHtml, bf.email),
    address: getTextById(basicHtml, bf.address),
  };

  const [{ html: mentorHtml }, { html: facultyHtml }, { html: attInitHtml }] = await Promise.all([
    fetchHtml(links.STUDENT_MENTOR_DETAILS_URL),
    fetchHtml(links.STUDENT_FACULTY_DETAILS_URL),
    fetchHtml(links.STUDENT_ATTENDANCE_DETAILS_URL),
  ]);

  const attCfg = config.attendance;
  const ddCtrl = getControlMeta(attInitHtml, attCfg.dropdown_id);
  const searchCtrl = getControlMeta(attInitHtml, attCfg.search_btn_id);
  const teVal = resolveSelectOption(attInitHtml, attCfg.dropdown_id, attCfg.theory_val);
  const peVal = resolveSelectOption(attInitHtml, attCfg.dropdown_id, attCfg.practical_val);

  const { html: teHtml } = await fetchHtml(links.STUDENT_ATTENDANCE_DETAILS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: serializeAspForm(attInitHtml, { [ddCtrl.name]: teVal, [searchCtrl.name]: searchCtrl.value || 'Search' }),
  });
  const teParsed = parseAttendanceData(teHtml, attCfg);

  const { html: prHtml } = await fetchHtml(links.STUDENT_ATTENDANCE_DETAILS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: serializeAspForm(teHtml, { [ddCtrl.name]: peVal, [searchCtrl.name]: searchCtrl.value || 'Search' }),
  });
  const prParsed = parseAttendanceData(prHtml, attCfg);

  const mentorData = { mentor: getTextById(mentorHtml, config.mentor.fields.mentor) };
  const facultyData = parseTableById(facultyHtml, config.faculty.table_id);
  const attendancePayload = {
    practical_percentage: prParsed.percent,
    theory_percentage: teParsed.percent,
    theory: teParsed.data,
    practical: prParsed.data,
  };

  await AsyncStorage.multiSet([
    ['BASIC_DETAILS', JSON.stringify(basicProfile)],
    ['MENTOR_DATA', JSON.stringify(mentorData)],
    ['FACULTY_DATA', JSON.stringify(facultyData)],
    ['ATTENDANCE_DATA', JSON.stringify(attendancePayload)],
    ['USER_CREDENTIALS', JSON.stringify({ name: credentials.name.trim(), rollNo: credentials.rollNo.trim(), passw: credentials.passw })],
  ]);

  return { basicProfile, mentorData, facultyData, attendancePayload };
}

export async function fetchArsdNotices({ signal } = {}) {
  const { html } = await fetchHtml(NOTICES_URL, { signal });
  const cards = html.split(/class=["'][^"']*announcement-item-card[^"']*["']/i).slice(1);
  const prevYear = String(new Date().getFullYear() - 1);
  const seen = new Set();
  const notices = [];

  for (const card of cards) {
    const link =
      card.match(/<a[^>]*class=["'][^"']*announcement-main-title[^"']*["'][^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i) ||
      card.match(/<a[^>]*href=["']([^"']+)["'][^>]*class=["'][^"']*announcement-main-title[^"']*["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!link) continue;

    const title = stripTags(link[2]);
    const day = stripTags((card.match(/class=["'][^"']*day-text[^"']*["'][^>]*>([\s\S]*?)<\//i) || [])[1]);
    const monthYear = stripTags((card.match(/class=["'][^"']*month-year-text[^"']*["'][^>]*>([\s\S]*?)<\//i) || [])[1]);
    const date = `${day} ${monthYear}`.trim();

    if (date && date.includes(prevYear)) break;
    if (!title || !link[1] || seen.has(title)) continue;

    seen.add(title);
    const href = link[1].trim();
    const url = href.startsWith('http') ? href : new URL(href, NOTICES_URL).toString();
    notices.push({ id: title, title, url, date: date || 'New' });
  }

  if (notices.length > 0) {
    await AsyncStorage.setItem('SAVED_NOTICES', JSON.stringify(notices.slice(0, 10)));
  }

  return notices;
}
