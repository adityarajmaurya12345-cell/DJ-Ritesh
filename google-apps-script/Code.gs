/**
 * DJ Ritesh — Google Sheet Review Database Backend (Google Apps Script)
 *
 * SETUP:
 * 1. Create or open a Google Sheet.
 * 2. Click Extensions -> Apps Script.
 * 3. Delete any starter code and paste this entire file into Code.gs.
 * 4. Click Save, then Deploy -> New deployment -> Select type: Web app.
 * 5. Set:
 *      - Execute as: Me
 *      - Who has access: Anyone
 * 6. Click Deploy, authorize permissions, and copy the Web App URL (ends with /exec).
 * 7. Paste that URL into config.js -> googleSheetApiUrl.
 */

const SHEET_NAME = "Reviews";
const HEADERS = [
  "id",
  "name",
  "event",
  "rating",
  "tags",
  "message",
  "createdAt",
  "dateLabel",
];

const MAX_NAME_LEN = 80;
const MAX_EVENT_LEN = 60;
const MAX_MESSAGE_LEN = 1500;
const MAX_TAGS = 10;
const MAX_TAG_LEN = 50;
const TIMEZONE = "Asia/Kolkata";

/**
 * Adds a helper menu inside the Google Sheet UI.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("DJ Ritesh DB")
    .addItem("Setup Reviews Sheet", "setupReviewsSheet")
    .addItem("Show Review Summary", "showReviewSummary")
    .addToUi();
}

/**
 * Creates/formats the Reviews tab if it does not already exist.
 * Safe to run multiple times.
 */
function setupReviewsSheet() {
  const sheet = getOrCreateSheet_();
  const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
  const existingHeaders = headerRange.getValues()[0];
  const needsHeaders = existingHeaders.every((val) => String(val).trim() === "");

  if (needsHeaders) {
    headerRange.setValues([HEADERS]);
  } else if (existingHeaders[0] !== HEADERS[0] || existingHeaders.length < HEADERS.length) {
    headerRange.setValues([HEADERS]);
  }

  headerRange
    .setFontWeight("bold")
    .setBackground("#3b0812")
    .setFontColor("#ffe094");

  sheet.setFrozenRows(1);

  // Friendly column widths for reading directly inside Google Sheets
  sheet.setColumnWidth(1, 175); // id
  sheet.setColumnWidth(2, 160); // name
  sheet.setColumnWidth(3, 150); // event
  sheet.setColumnWidth(4, 70);  // rating
  sheet.setColumnWidth(5, 240); // tags
  sheet.setColumnWidth(6, 420); // message
  sheet.setColumnWidth(7, 135); // createdAt
  sheet.setColumnWidth(8, 165); // dateLabel

  return sheet;
}

/**
 * Displays a quick popup summary inside Google Sheets.
 */
function showReviewSummary() {
  const reviews = readAllReviews_();
  const count = reviews.length;
  const avg =
    count > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(2)
      : "0.00";
  SpreadsheetApp.getUi().alert(
    "DJ Ritesh Reviews Summary",
    "Total Reviews: " + count + "\nAverage Rating: " + avg + " ★",
    SpreadsheetApp.getUi().ButtonSet.OK
  );
}

/**
 * GET handler — returns all reviews sorted newest-first as JSON.
 * Supports:
 *   - ?action=health   -> quick health check
 *   - ?format=array    -> returns bare JSON array instead of { ok, reviews }
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) || {};

    if (params.action === "health") {
      const sheet = getOrCreateSheet_();
      const rowCount = Math.max(0, sheet.getLastRow() - 1);
      return jsonResponse_({
        ok: true,
        status: "healthy",
        sheet: SHEET_NAME,
        count: rowCount,
        timestamp: Date.now(),
      });
    }

    const reviews = readAllReviews_();

    if (params.format === "array") {
      return jsonResponse_(reviews);
    }

    const total = reviews.length;
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    const avg = total > 0 ? Number((sum / total).toFixed(1)) : 0;

    return jsonResponse_({
      ok: true,
      count: total,
      averageRating: avg,
      updatedAt: Date.now(),
      reviews: reviews,
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: "Failed to load reviews: " + (err && err.message ? err.message : String(err)),
    });
  }
}

/**
 * POST handler — validates and appends a new review row atomically.
 * Accepts JSON body (text/plain or application/json) or form fields.
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);

    const payload = parseIncomingPayload_(e);
    if (!payload) {
      return jsonResponse_({ ok: false, error: "Invalid or empty request body." });
    }

    const rawMessage = String(payload.message || "").trim();
    if (!rawMessage) {
      return jsonResponse_({ ok: false, error: "Review message is required." });
    }

    const now = Date.now();
    const id = "rev_" + now + "_" + Math.floor(Math.random() * 100000);
    const name = clampText_(payload.name || "Party Guest", MAX_NAME_LEN) || "Party Guest";
    const event = clampText_(payload.event || "Wedding Sangeet", MAX_EVENT_LEN) || "Wedding Sangeet";
    const rating = clampRating_(payload.rating);
    const tags = normalizeTags_(payload.tags);
    const message = clampText_(rawMessage, MAX_MESSAGE_LEN);
    const dateLabel = Utilities.formatDate(new Date(now), TIMEZONE, "d MMM yyyy, h:mm a");

    const sheet = getOrCreateSheet_();
    sheet.appendRow([
      id,
      preventFormulaInjection_(name),
      preventFormulaInjection_(event),
      rating,
      JSON.stringify(tags),
      preventFormulaInjection_(message),
      now,
      dateLabel,
    ]);

    const savedReview = {
      id: id,
      name: name,
      event: event,
      rating: rating,
      tags: tags,
      message: message,
      createdAt: now,
      date: dateLabel,
    };

    return jsonResponse_({
      ok: true,
      review: savedReview,
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: "Failed to save review: " + (err && err.message ? err.message : String(err)),
    });
  } finally {
    try {
      lock.releaseLock();
    } catch (_) {
      // Lock was not acquired
    }
  }
}

/* =========================================
 * INTERNAL HELPERS
 * ========================================= */

function getOrCreateSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet
      .getRange(1, 1, 1, HEADERS.length)
      .setFontWeight("bold")
      .setBackground("#3b0812")
      .setFontColor("#ffe094");
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    sheet
      .getRange(1, 1, 1, HEADERS.length)
      .setFontWeight("bold")
      .setBackground("#3b0812")
      .setFontColor("#ffe094");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readAllReviews_() {
  const sheet = getOrCreateSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return [];
  }

  const values = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
  const reviews = [];

  for (let i = 0; i < values.length; i++) {
    const row = values[i];
    const message = stripSheetEscape_(String(row[5] || "").trim());
    const name = stripSheetEscape_(String(row[1] || "").trim());
    if (!message && !name) {
      continue;
    }

    const createdAtRaw = row[6];
    let createdAt = 0;
    if (createdAtRaw instanceof Date && !isNaN(createdAtRaw.getTime())) {
      createdAt = createdAtRaw.getTime();
    } else if (createdAtRaw !== "" && createdAtRaw !== null && createdAtRaw !== undefined) {
      const asNum = Number(createdAtRaw);
      if (!isNaN(asNum) && asNum > 0) {
        createdAt = asNum;
      } else {
        const parsed = Date.parse(String(createdAtRaw));
        if (!isNaN(parsed)) createdAt = parsed;
      }
    }

    const dateLabel =
      row[7] instanceof Date && !isNaN(row[7].getTime())
        ? Utilities.formatDate(row[7], TIMEZONE, "d MMM yyyy, h:mm a")
        : String(row[7] || "").trim();

    reviews.push({
      id: String(row[0] || "row_" + (i + 2)),
      name: name || "Party Guest",
      event: stripSheetEscape_(String(row[2] || "Wedding Sangeet").trim()) || "Wedding Sangeet",
      rating: clampRating_(row[3]),
      tags: normalizeTags_(row[4]),
      message: message,
      createdAt: createdAt,
      date: dateLabel,
    });
  }

  // Sort newest first
  reviews.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return reviews;
}

function parseIncomingPayload_(e) {
  if (e && e.postData && e.postData.contents) {
    try {
      return JSON.parse(e.postData.contents);
    } catch (_) {
      // Fallback to parameters below
    }
  }
  if (e && e.parameter && Object.keys(e.parameter).length > 0) {
    return e.parameter;
  }
  return null;
}

function normalizeTags_(rawTags) {
  let list = [];
  if (Array.isArray(rawTags)) {
    list = rawTags;
  } else if (typeof rawTags === "string") {
    const trimmed = rawTags.trim();
    if (!trimmed) {
      list = [];
    } else if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        list = Array.isArray(parsed) ? parsed : [trimmed];
      } catch (_) {
        list = trimmed.split(",");
      }
    } else {
      list = trimmed.split(",");
    }
  }

  return list
    .map((t) => clampText_(t, MAX_TAG_LEN))
    .filter(Boolean)
    .slice(0, MAX_TAGS);
}

function clampRating_(value) {
  const n = Math.round(Number(value));
  if (isNaN(n)) return 5;
  return Math.min(5, Math.max(1, n));
}

function clampText_(value, maxLen) {
  return String(value == null ? "" : value).trim().slice(0, maxLen);
}

/**
 * Prevents spreadsheet formula injection (e.g. "=IMPORTXML(...)") when storing untrusted input.
 */
function preventFormulaInjection_(value) {
  const str = String(value == null ? "" : value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function stripSheetEscape_(value) {
  const str = String(value == null ? "" : value);
  return str.startsWith("'") && /^'[=+\-@\t\r]/.test(str) ? str.slice(1) : str;
}

function jsonResponse_(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(
    ContentService.MimeType.JSON
  );
}
