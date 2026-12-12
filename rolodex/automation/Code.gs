const ROLODEX_FORM_ID = 'laNRYk';
const ROLODEX_RECIPIENT = 'kaazgarrett@gmail.com';
const ROLODEX_API = 'https://api.tally.so/forms/' + ROLODEX_FORM_ID + '/submissions';
const ROLODEX_DAY = 24 * 60 * 60 * 1000;

function installRolodex() {
  syncRolodex();
  if (!ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === 'syncRolodex')) {
    ScriptApp.newTrigger('syncRolodex').timeBased().everyMinutes(1).create();
  }
}

function syncRolodex() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;

  try {
    const properties = PropertiesService.getScriptProperties();
    const apiKey = properties.getProperty('TALLY_API_KEY');
    if (!apiKey) throw new Error('Set TALLY_API_KEY in the Apps Script project settings.');

    const now = Date.now();
    const savedCursor = properties.getProperty('ROLODEX_MAIL_CURSOR');
    let cursor = savedCursor ? JSON.parse(savedCursor) : { time: now, ids: [] };
    const weekStarts = now - 7 * ROLODEX_DAY;
    const total = tallyPage_(apiKey, 'limit=1').totalNumberOfSubmissionsPerFilter?.completed;
    if (!Number.isSafeInteger(total) || total < 0) throw new Error('Tally did not return a completed count.');

    const start = new Date(Math.min(cursor.time, weekStarts)).toISOString();
    const end = new Date(now).toISOString();
    const range = 'startDate=' + encodeURIComponent(start) + '&endDate=' + encodeURIComponent(end);
    const submissions = new Map();
    const questionTitles = new Map();
    let page = 1;
    let result;

    do {
      result = tallyPage_(apiKey, range + '&limit=100&page=' + page);
      for (const question of result.questions ?? []) {
        questionTitles.set(question.id, question.title);
      }
      for (const submission of result.submissions) {
        if (submission.isCompleted && submission.id && Number.isFinite(Date.parse(submission.submittedAt))) {
          submissions.set(submission.id, submission);
        }
      }
      page += 1;
    } while (result.hasMore);

    const recent = [...submissions.values()];
    const stats = {
      total,
      past24Hours: recent.filter(submission => Date.parse(submission.submittedAt) >= now - ROLODEX_DAY).length,
      past7Days: recent.filter(submission => Date.parse(submission.submittedAt) >= weekStarts).length,
      updatedAt: new Date(now).toISOString()
    };
    properties.setProperty('ROLODEX_PUBLIC_STATS', JSON.stringify({ total, updatedAt: stats.updatedAt }));

    if (!savedCursor) properties.setProperty('ROLODEX_MAIL_CURSOR', JSON.stringify(cursor));

    const pending = recent.filter(submission => {
      const time = Date.parse(submission.submittedAt);
      return time > cursor.time || (time === cursor.time && !cursor.ids.includes(submission.id));
    }).sort((first, second) => Date.parse(first.submittedAt) - Date.parse(second.submittedAt));

    const quota = pending.length ? MailApp.getRemainingDailyQuota() : 0;
    for (const submission of pending.slice(0, quota)) {
      sendRolodexEmail_(submission, stats, questionTitles);
      const time = Date.parse(submission.submittedAt);
      cursor = { time, ids: time === cursor.time ? [...cursor.ids, submission.id] : [submission.id] };
      properties.setProperty('ROLODEX_MAIL_CURSOR', JSON.stringify(cursor));
    }
  } finally {
    lock.releaseLock();
  }
}

function tallyPage_(apiKey, query) {
  const response = UrlFetchApp.fetch(ROLODEX_API + '?filter=completed&' + query, {
    headers: { Authorization: 'Bearer ' + apiKey, 'tally-version': '2025-02-01' },
    muteHttpExceptions: true
  });
  if (response.getResponseCode() !== 200) {
    throw new Error('Tally returned HTTP ' + response.getResponseCode() + '.');
  }
  const result = JSON.parse(response.getContentText());
  if (!Array.isArray(result.submissions)) throw new Error('Invalid Tally submission list.');
  return result;
}

function sendRolodexEmail_(submission, stats, questionTitles) {
  const answers = (submission.responses ?? []).flatMap(response => {
    const value = response.formattedAnswer ?? response.answer;
    if (value == null || value === '') return [];
    const answer = typeof value === 'object' ? JSON.stringify(value) : String(value);
    return [(questionTitles.get(response.questionId) || 'Response') + '\n' + answer];
  });
  const responseText = answers.join('\n\n') || 'The questionnaire was submitted with all questions blank.';
  const answerLimit = 45000;
  const body = [
    'A new Project Rolodex questionnaire was completed.',
    'Submitted ' + Utilities.formatDate(new Date(submission.submittedAt), 'America/New_York', 'MMM d, yyyy h:mm a z'),
    'Total completed: ' + stats.total,
    'Completed in the past 24 hours: ' + stats.past24Hours,
    'Completed in the past 7 days: ' + stats.past7Days,
    '',
    responseText.length > answerLimit ? responseText.slice(0, answerLimit) + '\n\n[Additional text is available in Tally.]' : responseText,
    '',
    'Private submissions dashboard: https://tally.so/forms/' + ROLODEX_FORM_ID + '/submissions'
  ].join('\n');

  MailApp.sendEmail({
    to: ROLODEX_RECIPIENT,
    subject: 'Project Rolodex · New questionnaire · ' + stats.total + ' total',
    body,
    name: 'Project Rolodex'
  });
}

function doGet(event) {
  const stats = PropertiesService.getScriptProperties().getProperty('ROLODEX_PUBLIC_STATS') || '{}';
  if (event?.parameter?.format === 'jsonp') {
    return ContentService.createTextOutput('window.receiveRolodexStats?.(' + stats + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(stats).setMimeType(ContentService.MimeType.JSON);
}
