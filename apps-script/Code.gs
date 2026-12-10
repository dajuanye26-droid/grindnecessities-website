/**
 * Life After Sports survey — Google Sheets backend.
 *
 * Paste this into Extensions > Apps Script on the Google Sheet that should
 * hold responses, then deploy it as a web app (see SURVEY_SETUP.md).
 *
 * POST  -> appends one response row to the "Responses" tab.
 * GET   -> returns totals for the multiple-choice answers only (no written
 *          answers, no individual responses), which the public results page
 *          turns into charts.
 */

var SHEET_NAME = 'Responses';

// [field key sent by survey.html, column header in the sheet]
var FIELDS = [
  ['q1', '1. Highest level'],
  ['q1_other', '1. Highest level (other)'],
  ['q2', '2. Time since competing'],
  ['q3', '3. Biggest challenges'],
  ['q3_other', '3. Challenges (other)'],
  ['q4', '4. Prepared (1-5)'],
  ['q5', '5. Wish I had been prepared for'],
  ['q6', '6. Most positive aspects'],
  ['q6_other', '6. Positives (other)'],
  ['q7', '7. Skills that helped'],
  ['q7_other', '7. Skills (other)'],
  ['q8', '8. Positive accomplishment/discovery'],
  ['q9', '9. Support that would have helped'],
  ['q9_other', '9. Support (other)'],
  ['q10', '10. One thing to change']
];

// Only these are returned to the public results page.
var PUBLIC_FIELDS = ['q1', 'q2', 'q3', 'q4', 'q6', 'q7', 'q9'];

var LIST_SEPARATOR = ' | ';

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var data = JSON.parse(e.postData.contents);
    if (data.website) return json_({ ok: true }); // honeypot filled in: likely a bot
    var row = [new Date()].concat(FIELDS.map(function (f) { return clean_(data[f[0]]); }));
    getSheet_().appendRow(row);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Returns counts only, never individual responses, so nobody can be picked
// out of the public results.
function doGet() {
  var sheet = getSheet_();
  var lastRow = sheet.getLastRow();
  var totals = {};
  PUBLIC_FIELDS.forEach(function (key) { totals[key] = { answered: 0, counts: {} }; });
  var count = 0;
  if (lastRow > 1) {
    var values = sheet.getRange(2, 1, lastRow - 1, FIELDS.length + 1).getValues();
    var index = {};
    FIELDS.forEach(function (f, i) { index[f[0]] = i + 1; }); // +1 for timestamp column
    count = values.length;
    values.forEach(function (v) {
      PUBLIC_FIELDS.forEach(function (key) {
        var cell = String(v[index[key]]).replace(/^'/, '');
        var picks = cell ? cell.split(LIST_SEPARATOR) : [];
        var t = totals[key];
        if (picks.length) t.answered++;
        picks.forEach(function (p) { t.counts[p] = (t.counts[p] || 0) + 1; });
      });
    });
  }
  return json_({ ok: true, count: count, totals: totals });
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(['Submitted'].concat(FIELDS.map(function (f) { return f[1]; })));
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function clean_(value) {
  if (Array.isArray(value)) value = value.join(LIST_SEPARATOR);
  value = value == null ? '' : String(value).slice(0, 1000);
  // Stop answers starting with = + - @ from being run as spreadsheet formulas.
  if (/^[=+\-@]/.test(value)) value = "'" + value;
  return value;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- Outreach tracker ---------- */

var OUTREACH_SHEET = 'Outreach';
var OUTREACH_ROWS = 500;

// [header, column width, dropdown choices or 'date' or null]
var OUTREACH_COLUMNS = [
  ['Name', 170, null],
  ['Sport', 110, null],
  ['Highest level', 140, ['High school', 'Junior college', 'NCAA Division I', 'NCAA Division II', 'NCAA Division III', 'NAIA', 'Professional', 'Other']],
  ['Contact (phone / email / handle)', 220, null],
  ['Reached out via', 130, ['Instagram', 'Text', 'Phone call', 'Email', 'X', 'TikTok', 'LinkedIn', 'In person', 'Other']],
  ['Date reached out', 120, 'date'],
  ['Responded?', 110, ['Waiting', 'Yes', 'No']],
  ['Date responded', 120, 'date'],
  ['Took survey?', 110, ['Not yet', 'Yes', 'No']],
  ['Meeting', 120, ['Not set', 'Scheduled', 'Completed', 'Declined']],
  ['Meeting date', 120, 'date'],
  ['Next follow-up', 120, 'date'],
  ['Notes', 320, null]
];

// Adds a "Life After Sports" menu to the sheet so the tab can be set up from there.
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Life After Sports')
    .addItem('Set up Outreach tab', 'setupOutreachTab')
    .addToUi();
}

// Creates the Outreach tab, or refreshes its headers, dropdowns and colors.
// Safe to run again: it never deletes rows you've filled in.
function setupOutreachTab() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(OUTREACH_SHEET) || ss.insertSheet(OUTREACH_SHEET);
  var cols = OUTREACH_COLUMNS.length;
  var body = sheet.getRange(2, 1, OUTREACH_ROWS, cols);

  sheet.getRange(1, 1, 1, cols)
    .setValues([OUTREACH_COLUMNS.map(function (c) { return c[0]; })])
    .setFontWeight('bold').setBackground('#1B1E23').setFontColor('#F3EFE7');
  sheet.setFrozenRows(1);
  sheet.setFrozenColumns(1);

  OUTREACH_COLUMNS.forEach(function (c, i) {
    var col = sheet.getRange(2, i + 1, OUTREACH_ROWS, 1);
    sheet.setColumnWidth(i + 1, c[1]);
    if (c[2] === 'date') {
      col.setNumberFormat('mmm d, yyyy')
        .setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
    } else if (c[2]) {
      col.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(c[2], true).setAllowInvalid(false).build());
    }
  });
  body.setWrap(true).setVerticalAlignment('top');

  // Color-code the status columns.
  var green = '#D9F2E3', yellow = '#FFF3CD', red = '#F8D7DA', blue = '#DCE8FA';
  function colorRule(colIndex, value, color) {
    var range = sheet.getRange(2, colIndex + 1, OUTREACH_ROWS, 1);
    return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(value).setBackground(color).setRanges([range]).build();
  }
  var responded = indexOf_('Responded?'), took = indexOf_('Took survey?'), meeting = indexOf_('Meeting');
  sheet.setConditionalFormatRules([
    colorRule(responded, 'Yes', green), colorRule(responded, 'Waiting', yellow), colorRule(responded, 'No', red),
    colorRule(took, 'Yes', green), colorRule(took, 'No', red),
    colorRule(meeting, 'Scheduled', blue), colorRule(meeting, 'Completed', green), colorRule(meeting, 'Declined', red),
    // Follow-up date today or earlier, while still waiting on a reply: highlight it.
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=AND($' + colLetter_(indexOf_('Next follow-up')) + '2<>"", $' + colLetter_(indexOf_('Next follow-up')) + '2<=TODAY(), $' + colLetter_(responded) + '2<>"Yes")')
      .setBackground(yellow).setBold(true)
      .setRanges([sheet.getRange(2, indexOf_('Next follow-up') + 1, OUTREACH_ROWS, 1)])
      .build()
  ]);

  // Running totals, two columns to the right of the table.
  var nameCol = colLetter_(0), r = colLetter_(responded), t = colLetter_(took), m = colLetter_(meeting);
  var summary = [
    ['Summary', ''],
    ['Reached out', '=COUNTA(' + nameCol + '2:' + nameCol + ')'],
    ['Responded', '=COUNTIF(' + r + '2:' + r + ',"Yes")'],
    ['Waiting on reply', '=COUNTIF(' + r + '2:' + r + ',"Waiting")'],
    ['No response', '=COUNTIF(' + r + '2:' + r + ',"No")'],
    ['Response rate', '=IFERROR(COUNTIF(' + r + '2:' + r + ',"Yes")/COUNTA(' + nameCol + '2:' + nameCol + '),0)'],
    ['Took the survey', '=COUNTIF(' + t + '2:' + t + ',"Yes")'],
    ['Meetings scheduled', '=COUNTIF(' + m + '2:' + m + ',"Scheduled")'],
    ['Meetings completed', '=COUNTIF(' + m + '2:' + m + ',"Completed")']
  ];
  var sumCol = cols + 2;
  sheet.getRange(1, sumCol, summary.length, 2).setValues(summary);
  sheet.getRange(1, sumCol, 1, 2).setFontWeight('bold').setBackground('#1B1E23').setFontColor('#F3EFE7');
  sheet.getRange(6, sumCol + 1).setNumberFormat('0%');
  sheet.setColumnWidth(sumCol, 160);

  ss.setActiveSheet(sheet);
}

function indexOf_(header) {
  for (var i = 0; i < OUTREACH_COLUMNS.length; i++) if (OUTREACH_COLUMNS[i][0] === header) return i;
  throw new Error('No column ' + header);
}

function colLetter_(index) {
  return String.fromCharCode(65 + index); // fine while there are fewer than 26 columns
}
