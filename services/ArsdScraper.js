import { REMOTE_MANIFEST_URL, WEBSITE_JSON_URL, NOTICES_URL as noticesUrl } from "@/constants/links";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";

const FALLBACK_CONFIG = {
  login: {
    path_match: "login",
    fields: { roll_input: "txtrollno", name_input: "txtname", pass_input: "txtpassword", submit_btn: "btnsearch" },
  },
  basic_details: {
    path_match: "STD_Basic_Details.aspx",
    wait_for: "lbleno",
    fields: {
      enrollmentNumber: "lbleno",
      name: "lblname",
      rollNo: "lblrollno",
      fatherName: "lblfname",
      courseCode: "lblcoursecode",
      courseName: "lblcoursename",
      part: "lblpart",
      sem: "lblsem",
      mobile: "lblmobileno",
      email: "lblemail",
      address: "lbladdress_local",
    },
  },
  mentor: {
    path_match: "Mentor_Details.aspx",
    wait_for: "lblmentor_name",
    fields: { mentor: "lblmentor_name" },
  },
  attendance: {
    path_match: "Attendance_Report_Monthly.aspx",
    dropdown_id: "ddlpapertype",
    search_btn_id: "btnsearch",
    table_id: "gvshow",
    percent_label_id: "lbl_percentage",
    theory_val: "'TE'",
    practical_val: "'PE'",
  },
  faculty: {
    path_match: "Check_Student_Faculty_Details.aspx",
    table_id: "gvshow",
  },
  redirect: { path_match: "Home.aspx" },
};

const stripTags = (html = "") =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();

const syncNoticesInBackground = async () => {
  try {
    const res = await fetch(noticesUrl);
    if (!res.ok) return;
    const html = await res.text();
    const cards = html.split(/class=["'][^"']*announcement-item-card[^"']*["']/i).slice(1);
    const prevYear = (new Date().getFullYear() - 1).toString();
    const fresh = [];

    for (const card of cards) {
      if (fresh.length >= 3) break;
      const linkMatch =
        card.match(/<a[^>]*class=["'][^"']*announcement-main-title[^"']*["'][^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i) ||
        card.match(/<a[^>]*href=["']([^"']+)["'][^>]*class=["'][^"']*announcement-main-title[^"']*["'][^>]*>([\s\S]*?)<\/a>/i);
      if (!linkMatch) continue;

      const rawHref = linkMatch[1].trim();
      const title = stripTags(linkMatch[2]);
      const day = stripTags((card.match(/class=["'][^"']*day-text[^"']*["'][^>]*>([\s\S]*?)<\//i) || [])[1]);
      const monthYear = stripTags((card.match(/class=["'][^"']*month-year-text[^"']*["'][^>]*>([\s\S]*?)<\//i) || [])[1]);
      const date = `${day} ${monthYear}`.trim();

      if (date && date.includes(prevYear)) break;
      if (!title || !rawHref) continue;

      const url = rawHref.startsWith("http") ? rawHref : new URL(rawHref, noticesUrl).toString();
      fresh.push({ id: title, title, url, date: date || "New" });
    }

    if (fresh.length > 0) {
      const existingRaw = await AsyncStorage.getItem("SAVED_NOTICES");
      const existing = existingRaw ? JSON.parse(existingRaw) : [];
      const newIds = new Set(fresh.map((n) => n.id));
      await AsyncStorage.setItem("SAVED_NOTICES", JSON.stringify([...fresh, ...existing.filter((n) => !newIds.has(n.id))]));
    }
  } catch {
    // Non-blocking background sync
  }
};

const ArsdScraper = ({ credentials, onProgress, onLoginSuccess, onFinish, onError }) => {
  const webViewRef = useRef(null);
  const [websiteLinks, setWebsiteLinks] = useState(null);
  const [scraperConfig, setScraperConfig] = useState(null);
  const pendingBatchRef = useRef([]);
  const loginNotifiedRef = useRef(false);
  const errorNotifiedRef = useRef(false);

  useEffect(() => {
    let active = true;
    syncNoticesInBackground();

    const initializeScraper = async () => {
      try {
        const [[, cachedLinksRaw], [, cachedConfigRaw]] = await AsyncStorage.multiGet([
          "@website_links_cache",
          "@scraper_active_config",
        ]);

        const cachedLinks = cachedLinksRaw ? JSON.parse(cachedLinksRaw) : null;
        const cachedConfig = cachedConfigRaw ? JSON.parse(cachedConfigRaw) : null;

        if (cachedLinks && active) {
          setWebsiteLinks(cachedLinks);
          setScraperConfig(cachedConfig || FALLBACK_CONFIG);
        }

        const [linksRes, configRes] = await Promise.all([
          fetch(`${WEBSITE_JSON_URL}?t=${Date.now()}`),
          fetch(REMOTE_MANIFEST_URL).catch(() => null),
        ]);

        if (!linksRes.ok) throw new Error("Failed to fetch website links");
        const freshLinks = await linksRes.json();

        let freshConfig = cachedConfig || FALLBACK_CONFIG;
        if (configRes && configRes.ok) {
          const manifestData = await configRes.json();
          const activeVersion = manifestData.active_version.toString();
          freshConfig = manifestData.versions[activeVersion].routes;
        }

        await AsyncStorage.multiSet([
          ["@website_links_cache", JSON.stringify(freshLinks)],
          ["@scraper_active_config", JSON.stringify(freshConfig)],
        ]);

        if (active && !cachedLinks) {
          setWebsiteLinks(freshLinks);
          setScraperConfig(freshConfig);
        }
      } catch (err) {
        console.log("Initialization Error:", err);
        if (active && !websiteLinks) {
          onError?.("Failed to connect to configuration servers.");
        }
      }
    };

    initializeScraper();
    return () => { active = false; };
  }, []);

  const earlyBlockScript = `
    (function() {
      const style = document.createElement('style');
      style.textContent = 'img, svg, video, iframe, link[rel="stylesheet"], .header-banner { display: none !important; }';
      (document.head || document.documentElement).appendChild(style);
    })();
    true;
  `;

  const generateScraperScript = (config, creds, links) => `
    (function() {
      const CFG = ${JSON.stringify(config)};
      const CREDS = ${JSON.stringify(creds)};
      const LINKS = ${JSON.stringify(links)};

      const post = (type, payload) => {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type, payload }));
        }
      };
      const log = (msg) => post('log', { message: msg });
      const sendData = (type, data) => post(type, data);
      const sendError = (msg) => {
        sessionStorage.removeItem("login_attempted");
        post('error', { message: msg });
      };

      const getText = (root, id) => {
        const el = root.getElementById(id);
        return el ? el.textContent.trim() : "";
      };

      const waitForElement = (id, callback, timeout = 10000) => {
        const immediate = document.getElementById(id);
        if (immediate) return callback(immediate);

        let done = false;
        const finish = (el) => {
          if (done) return;
          done = true;
          observer.disconnect();
          clearTimeout(timer);
          callback(el);
        };

        const observer = new MutationObserver(() => {
          const el = document.getElementById(id);
          if (el) finish(el);
        });
        observer.observe(document.documentElement, { childList: true, subtree: true });

        const timer = setTimeout(() => finish(document.getElementById(id)), timeout);
      };

      // Validates that the fetched document is an authenticated student record, NOT a login redirect or blank page
      const parseVerifiedBasicDetails = (doc) => {
        if (!doc || doc.getElementById(CFG.login.fields.roll_input)) return null;

        const bf = CFG.basic_details.fields;
        const enrollmentNumber = getText(doc, bf.enrollmentNumber);
        const portalRollNo = getText(doc, bf.rollNo);
        const portalName = getText(doc, bf.name);

        if (!enrollmentNumber && !portalRollNo) return null;

        return {
          name: portalName || CREDS.name,
          rollNo: portalRollNo || CREDS.rollNo,
          enrollmentNumber,
          fatherName: getText(doc, bf.fatherName),
          course: [getText(doc, bf.courseCode), getText(doc, bf.courseName)].filter(Boolean).join(" - "),
          year: [getText(doc, bf.part), getText(doc, bf.sem) ? "Sem " + getText(doc, bf.sem) : ""].filter(Boolean).join(" "),
          mobile: getText(doc, bf.mobile),
          email: getText(doc, bf.email),
          address: getText(doc, bf.address),
        };
      };

      const resolveOptionValue = (selectEl, rawVal) => {
        if (!selectEl) return rawVal;
        const normalized = parseInt(rawVal, 10).toString();
        const padded = rawVal.length < 2 ? "0" + rawVal : rawVal;
        for (let i = 0; i < selectEl.options.length; i++) {
          const optVal = selectEl.options[i].value;
          if (optVal === rawVal || optVal === normalized || optVal === padded) return optVal;
        }
        return rawVal;
      };

      const parseAttendanceTable = (doc, r) => {
        const msgLabel = doc.getElementById("lblmsg");
        if (msgLabel && msgLabel.textContent.toLowerCase().includes("no record found")) return {};

        const extractedData = {};
        const table = doc.getElementById(r.table_id);
        if (!table) return extractedData;

        const rows = Array.from(table.querySelectorAll("tr"));
        if (rows.length < 2) return extractedData;
        const headers = Array.from(rows[0].querySelectorAll("th")).map((th) => th.textContent.trim());

        rows.slice(1).forEach((row) => {
          const cols = row.querySelectorAll("td");
          if (cols.length === 0) return;
          const rowData = {};
          headers.forEach((h, i) => { rowData[h] = cols[i]?.textContent.trim(); });

          let subject = "General";
          for (const k of Object.keys(rowData)) {
            if (k.toUpperCase().includes("PAPER_NAME") && rowData[k] && rowData[k].trim() !== "") {
              subject = rowData[k];
              break;
            }
          }
          if (!extractedData[subject]) extractedData[subject] = [];
          extractedData[subject].push(rowData);
        });
        return extractedData;
      };

      const extractPercent = (doc, labelId, dataObj) => {
        const lbl = doc.getElementById(labelId);
        if (!lbl || Object.keys(dataObj).length === 0) return "0";
        const parts = lbl.textContent.split(": ");
        return parts.length > 1 ? parts[1].trim() : "0";
      };

      const serializeAspForm = (doc, overrideFields = {}) => {
        const params = new URLSearchParams();
        const form = doc.querySelector("form") || doc;
        form.querySelectorAll("input, select, textarea").forEach((el) => {
          if (!el.name || el.disabled) return;
          const tag = el.tagName.toLowerCase();
          const type = (el.type || "").toLowerCase();
          if (tag === "input" && ["submit", "button", "image", "reset", "file"].includes(type)) return;
          if ((type === "checkbox" || type === "radio") && !el.checked) return;
          params.set(el.name, el.value ?? "");
        });
        Object.entries(overrideFields).forEach(([k, v]) => {
          if (k) params.set(k, v);
        });
        return params;
      };

      const fetchAndParseDoc = async (targetUrl, options = {}) => {
        const res = await fetch(targetUrl, { credentials: "include", ...options });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const html = await res.text();
        return new DOMParser().parseFromString(html, "text/html");
      };

      const runFastAuthenticatedSync = async (initialDoc) => {
        try {
          log("Verifying student profile...");

          // Step 1: Verify Basic Details FIRST before claiming login succeeded
          const basicDoc = initialDoc || (await fetchAndParseDoc(LINKS.STUDENT_BASIC_DETAILS_URL));
          const profile = parseVerifiedBasicDetails(basicDoc);

          if (!profile) {
            sendError("Invalid credentials. Please check your Roll No., Full Name, and Password.");
            return;
          }

          // Confirmed authenticated session with real student record
          post("login_success", {});
          sendData("data_basic", profile);
          log("Syncing attendance & faculty...");

          // Step 2: Fetch Mentor, Faculty, and Attendance in parallel
          const [mentorDoc, facultyDoc, attInitDoc] = await Promise.all([
            fetchAndParseDoc(LINKS.STUDENT_MENTOR_DETAILS_URL),
            fetchAndParseDoc(LINKS.STUDENT_FACULTY_DETAILS_URL),
            fetchAndParseDoc(LINKS.STUDENT_ATTENDANCE_DETAILS_URL),
          ]);

          sendData("data_mentor", { mentor: getText(mentorDoc, CFG.mentor.fields.mentor) });

          const faculty = [];
          const fTable = facultyDoc.getElementById(CFG.faculty.table_id);
          if (fTable) {
            const rows = Array.from(fTable.querySelectorAll("tr"));
            if (rows.length > 1) {
              const headers = Array.from(rows[0].querySelectorAll("th")).map((th) => th.textContent.trim());
              rows.slice(1).forEach((row) => {
                const cols = row.querySelectorAll("td");
                if (cols.length === 0) return;
                const rowData = {};
                headers.forEach((h, i) => { rowData[h] = cols[i]?.textContent.trim(); });
                faculty.push(rowData);
              });
            }
          }
          sendData("data_faculty", faculty);

          const r = CFG.attendance;
          const selectEl = attInitDoc.getElementById(r.dropdown_id);
          const searchBtn = attInitDoc.getElementById(r.search_btn_id);
          if (!selectEl || !searchBtn) throw new Error("Attendance form controls missing");

          const teOptionVal = resolveOptionValue(selectEl, r.theory_val);
          const peOptionVal = resolveOptionValue(selectEl, r.practical_val);

          const teDoc = await fetchAndParseDoc(LINKS.STUDENT_ATTENDANCE_DETAILS_URL, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: serializeAspForm(attInitDoc, {
              [selectEl.name]: teOptionVal,
              [searchBtn.name]: searchBtn.value || "Search",
            }).toString(),
          });

          const teData = parseAttendanceTable(teDoc, r);
          const theoryPercent = extractPercent(teDoc, r.percent_label_id, teData);

          const prDoc = await fetchAndParseDoc(LINKS.STUDENT_ATTENDANCE_DETAILS_URL, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: serializeAspForm(teDoc, {
              [selectEl.name]: peOptionVal,
              [searchBtn.name]: searchBtn.value || "Search",
            }).toString(),
          });

          const prData = parseAttendanceTable(prDoc, r);
          const practicalPercent = extractPercent(prDoc, r.percent_label_id, prData);

          sendData("data_attendance", {
            practical_percentage: practicalPercent,
            theory_percentage: theoryPercent,
            theory: teData,
            practical: prData,
          });

          sendData("complete", {});
        } catch (err) {
          sendError("Unable to fetch portal data. Please try again.");
        }
      };

      const url = window.location.href;
      const isLoginPage =
        url.toLowerCase().includes(CFG.login.path_match.toLowerCase()) ||
        Boolean(document.getElementById(CFG.login.fields.roll_input));

      // --- 1. LOGIN ROUTE ---
      if (isLoginPage) {
        if (sessionStorage.getItem("login_attempted") === "true") {
          sendError("Invalid Roll No., Full Name, or Password.");
          return;
        }

        const f = CFG.login.fields;
        waitForElement(f.roll_input, (input) => {
          if (!input) {
            sendError("Connection timed out. Login page not loading.");
            return;
          }

          log("Verifying credentials...");
          input.value = CREDS.rollNo;
          document.getElementById(f.name_input).value = CREDS.name;
          document.getElementById(f.pass_input).value = CREDS.passw;

          const btn = document.getElementById(f.submit_btn) || document.querySelector('input[type="submit"]');
          if (btn) {
            sessionStorage.setItem("login_attempted", "true");

            // Catch inline ASP.NET UpdatePanel error labels without full page reload
            const msgObserver = new MutationObserver(() => {
              const errEl = document.getElementById("lblmsg") || document.getElementById("lblerror");
              const errText = errEl ? errEl.textContent.trim() : "";
              if (errText && /invalid|incorrect|wrong|not found|error/i.test(errText)) {
                msgObserver.disconnect();
                sendError(errText);
              }
            });
            msgObserver.observe(document.body, { childList: true, subtree: true, characterData: true });

            btn.click();
            setTimeout(() => {
              msgObserver.disconnect();
              if (
                window.location.href.toLowerCase().includes(CFG.login.path_match.toLowerCase()) ||
                document.getElementById(f.roll_input)
              ) {
                sendError("Invalid credentials or portal not responding. Please check your details.");
              }
            }, 15000);
          }
        });
      }

      // --- 2. POST-LOGIN LANDING (BASIC DETAILS OR REDIRECT) ---
      else if (url.includes(CFG.basic_details.path_match)) {
        sessionStorage.removeItem("login_attempted");
        waitForElement(CFG.basic_details.wait_for, () => {
          runFastAuthenticatedSync(document);
        });
      }

      else if (url.includes(CFG.redirect.path_match)) {
        sessionStorage.removeItem("login_attempted");
        runFastAuthenticatedSync(null);
      }

      // --- 3. ERROR / PASSWORD GENERATION PAGE ---
      else if (url.includes("Generate_Std_Password.aspx")) {
        sendError("Invalid credentials or portal password not generated.");
      }
    })();
    true;
  `;

  const handleMessage = async (event) => {
    try {
      const { type, payload } = JSON.parse(event.nativeEvent.data);

      if (type === "log") {
        onProgress?.(payload.message);
      } else if (type === "login_success") {
        if (!loginNotifiedRef.current) {
          loginNotifiedRef.current = true;
          onLoginSuccess?.();
        }
      } else if (type === "error") {
        if (!errorNotifiedRef.current) {
          errorNotifiedRef.current = true;
          pendingBatchRef.current = [];
          console.warn("⚠️ Scraper Error:", payload.message);
          onError?.(payload.message);
        }
      } else if (type === "data_basic") {
        pendingBatchRef.current.push(["BASIC_DETAILS", JSON.stringify(payload)]);
      } else if (type === "data_attendance") {
        pendingBatchRef.current.push(["ATTENDANCE_DATA", JSON.stringify(payload)]);
      } else if (type === "data_faculty") {
        pendingBatchRef.current.push(["FACULTY_DATA", JSON.stringify(payload)]);
      } else if (type === "data_mentor") {
        pendingBatchRef.current.push(["MENTOR_DATA", JSON.stringify(payload)]);
      } else if (type === "complete") {
        pendingBatchRef.current.push(["USER_CREDENTIALS", JSON.stringify(credentials)]);
        await AsyncStorage.multiSet(pendingBatchRef.current);
        pendingBatchRef.current = [];
        onFinish?.("DONE");
      }
    } catch (e) {
      console.error("Parser Error:", e);
      if (!errorNotifiedRef.current) {
        errorNotifiedRef.current = true;
        onError?.("Data parsing failed.");
      }
    }
  };

  if (!websiteLinks || !scraperConfig) return null;

  return (
    <View style={styles.hiddenContainer}>
      <WebView
        ref={webViewRef}
        source={{ uri: websiteLinks.STUDENT_PORTAL_URL }}
        injectedJavaScriptBeforeContentLoaded={earlyBlockScript}
        injectedJavaScript={generateScraperScript(scraperConfig, credentials, websiteLinks)}
        mixedContentMode="always"
        javaScriptEnabled={true}
        domStorageEnabled={true}
        loadsImagesAutomatically={false}
        blockNetworkImage={true}
        cacheEnabled={true}
        builtInZoomControls={false}
        displayZoomControls={false}
        onMessage={handleMessage}
        onError={(e) => {
          if (!errorNotifiedRef.current) {
            errorNotifiedRef.current = true;
            onError?.("Network Error: " + e.nativeEvent.description);
          }
        }}
        userAgent="Mozilla/5.0 (Linux; Android 10; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/87.0.4280.141 Mobile Safari/537.36"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  hiddenContainer: { height: 0, width: 0, opacity: 0, position: "absolute" },
});

export default ArsdScraper;
