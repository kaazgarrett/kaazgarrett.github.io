const ROLODEX_RECIPIENT = 'kaazgarrett@gmail.com';
const ROLODEX_SHEET_ID = 'ROLODEX_PRIVATE_SHEET_ID';
const ROLODEX_DAY = 24 * 60 * 60 * 1000;
const ROLODEX_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const ROLODEX_SCALE = /^(?:[1-9]|10)$/;
const ROLODEX_PERMISSION = /^(?:Yes|No|Let’s discuss first)$/;
const ROLODEX_FIELDS = [
  ['name', 'What’s your name?', 120],
  ['age', 'How old are you?', 3, /^(?:\d{1,2}|1[0-2]\d|130)$/],
  ['location', 'Where are you based?', 120],
  ['interests', 'What do you do, and what are some of your interests or passions?', 2000],
  ['connection', 'How connected do you feel to other people? (1–10)', 2, ROLODEX_SCALE],
  ['connectionsWanted', 'What kinds of connections would you like more of in your life?', 2000],
  ['physical', 'How physically well do you feel? (1–10)', 2, ROLODEX_SCALE],
  ['activities', 'What do you enjoy doing physically, or wish you did more of?', 2000],
  ['mental', 'How mentally and spiritually well do you feel? (1–10)', 2, ROLODEX_SCALE],
  ['purpose', 'What brings you happiness, peace, or purpose?', 2000],
  ['financial', 'How financially secure do you feel? (1–10)', 2, ROLODEX_SCALE],
  ['professionalGoals', 'What are you working toward financially or professionally?', 2000],
  ['aspirations', 'One year from now, what are some things you hope to have achieved?', 2000],
  ['priority', 'What’s your biggest priority right now?', 2000],
  ['skills', 'What skills, expertise, or experiences could you share with others?', 2000],
  ['helpWanted', 'What could you use a little help with?', 2000],
  ['introductions', 'Is there anyone in particular, or any type of person, you’d love to meet?', 2000],
  ['contact', 'What’s the best way to stay in touch with you?', 200],
  ['profileConsent', 'May I keep a private profile of your responses for Project Rolodex?', 20, ROLODEX_PERMISSION],
  ['aiConsent', 'May I use AI tools to analyze your responses and identify potential connections?', 20, ROLODEX_PERMISSION],
  ['artwork', 'Would you like a piece of original artwork?', 5, /^(?:Yes|No|Maybe)$/],
  ['artworkAddress', 'If you’d like artwork, where can I send it?', 2000],
  ['referrals', 'Who are up to two people you think I should interview for Project Rolodex, and why?', 2000],
  ['referralContact', 'Would you be willing to introduce us, or share contact details with their permission?', 2000]
];

function installRolodex() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const properties = PropertiesService.getScriptProperties();
    if (!properties.getProperty(ROLODEX_SHEET_ID)) {
      const spreadsheet = SpreadsheetApp.create('Project Rolodex — Private responses');
      const sheet = spreadsheet.getSheets()[0];
      sheet.setName('Responses');
      sheet.appendRow(['Receipt ID', 'Submitted at', 'Email sent at', 'Answers']);
      sheet.setFrozenRows(1);
      sheet.setColumnWidth(4, 550);
      sheet.getRange('D:D').setWrap(true);
      properties.setProperty(ROLODEX_SHEET_ID, spreadsheet.getId());
    }
    if (!ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === 'retryRolodexEmails')) {
      ScriptApp.newTrigger('retryRolodexEmails').timeBased().everyMinutes(1).create();
    }
  } finally {
    lock.releaseLock();
  }
}

function doGet(event) {
  const parameters = event?.parameter ?? {};
  const request = /^\d{1,10}$/.test(parameters.request ?? '') ? parameters.request : '';
  const sheet = responseSheet_();
  const result = { request, total: sheet.getLastRow() - 1 };
  if (ROLODEX_ID.test(parameters.receipt ?? '')) {
    result.received = Boolean(receiptRow_(sheet, parameters.receipt));
  }
  if (parameters.format === 'jsonp') {
    return ContentService.createTextOutput('window.receiveRolodexStats?.(' + JSON.stringify(result) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return json_(result);
}

function doPost(event) {
  const submission = parseRolodexSubmission_(event?.postData?.contents);
  if (!submission) return json_({ ok: false });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return json_({ ok: false });
  try {
    const sheet = responseSheet_();
    if (receiptRow_(sheet, submission.id)) {
      return json_({ ok: true, total: sheet.getLastRow() - 1 });
    }

    const submittedAt = new Date();
    sheet.appendRow([submission.id, submittedAt, '', submission.answers]);
    SpreadsheetApp.flush();
    const row = sheet.getLastRow();
    const stats = rolodexStats_(sheet, submittedAt.getTime());
    if (MailApp.getRemainingDailyQuota() > 0) {
      sendRolodexEmail_(sheet, row, submittedAt, submission.answers, stats);
    }
    return json_({ ok: true, total: stats.total });
  } finally {
    lock.releaseLock();
  }
}

function retryRolodexEmails() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const sheet = responseSheet_();
    const total = sheet.getLastRow() - 1;
    const quota = Math.min(20, MailApp.getRemainingDailyQuota());
    if (!total || !quota) return;

    const rows = sheet.getRange(2, 2, total, 2).getValues();
    const stats = rolodexStats_(sheet, Date.now());
    let attempts = 0;
    for (const [index, [submittedAt, sentAt]] of rows.entries()) {
      if (sentAt) continue;
      const row = index + 2;
      const answers = sheet.getRange(row, 4).getValue();
      sendRolodexEmail_(sheet, row, submittedAt, answers, stats);
      attempts += 1;
      if (attempts === quota) break;
    }
  } finally {
    lock.releaseLock();
  }
}

function parseRolodexSubmission_(contents) {
  if (typeof contents !== 'string' || contents.length > 65000) return null;
  let body;
  try {
    body = JSON.parse(contents);
  } catch {
    return null;
  }
  if (typeof body?.id !== 'string' || !ROLODEX_ID.test(body.id) || body.companyWebsite
    || !body.answers || typeof body.answers !== 'object' || Array.isArray(body.answers)) return null;

  const answers = [];
  for (const [name, question, max, pattern] of ROLODEX_FIELDS) {
    const value = body.answers[name] ?? '';
    if (typeof value !== 'string' || value.length > max) return null;
    const answer = value.trim();
    if (!answer) continue;
    if (pattern && !pattern.test(answer)) return null;
    answers.push(question + '\n' + answer);
  }
  if (!answers.length) return null;
  return { id: body.id, answers: answers.join('\n\n') };
}

function responseSheet_() {
  const id = PropertiesService.getScriptProperties().getProperty(ROLODEX_SHEET_ID);
  if (!id) throw new Error('Run installRolodex before deploying the web app.');
  return SpreadsheetApp.openById(id).getSheetByName('Responses');
}

function receiptRow_(sheet, id) {
  const total = sheet.getLastRow() - 1;
  if (total === 0) return 0;
  const match = sheet.getRange(2, 1, total, 1).createTextFinder(id).matchEntireCell(true).findNext();
  return match ? match.getRow() : 0;
}

function rolodexStats_(sheet, now) {
  const total = sheet.getLastRow() - 1;
  const times = sheet.getRange(2, 2, total, 1).getValues().flat().map(value => new Date(value).getTime());
  return {
    total,
    past24Hours: times.filter(time => time >= now - ROLODEX_DAY).length,
    past7Days: times.filter(time => time >= now - 7 * ROLODEX_DAY).length
  };
}

function sendRolodexEmail_(sheet, row, submittedAt, answers, stats) {
  try {
    MailApp.sendEmail({
      to: ROLODEX_RECIPIENT,
      name: 'Project Rolodex',
      subject: 'Project Rolodex · New questionnaire · ' + stats.total + ' total',
      body: [
        'A new Project Rolodex questionnaire was completed.',
        'Submitted ' + Utilities.formatDate(new Date(submittedAt), 'America/New_York', 'MMM d, yyyy h:mm a z'),
        'Total completed: ' + stats.total,
        'Completed in the past 24 hours: ' + stats.past24Hours,
        'Completed in the past 7 days: ' + stats.past7Days,
        '',
        answers
      ].join('\n')
    });
  } catch {
    // The private response is already saved. The retry trigger can send it later.
    return;
  }
  sheet.getRange(row, 3).setValue(new Date());
  SpreadsheetApp.flush();
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
