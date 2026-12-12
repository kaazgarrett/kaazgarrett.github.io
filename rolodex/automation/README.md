# Project Rolodex submission service

The questionnaire is part of the website. Its Apps Script endpoint saves each completed submission to a private Google Sheet, updates the public count, and emails the answers with the total and the past 24-hour and seven-day counts to `kaazgarrett@gmail.com`. The endpoint exposes only the aggregate count and confirmation that a particular random receipt was saved.

## Deploy from Kaaz’s Google account

1. Create a [standalone Apps Script project](https://script.google.com/home/projects/create) and paste in [Code.gs](Code.gs).
2. Run `installRolodex` in the editor and authorize the project to create the private response sheet and send email. This also installs a retry trigger for emails Google cannot deliver immediately. Re-running setup reuses the same sheet and trigger.
3. Choose **Deploy → New deployment → Web app**. Set **Execute as** to **Me** and **Who has access** to **Anyone** so respondents can submit without a Google login. Keep the script project and response sheet private.
4. Copy the resulting public `/exec` URL into the form’s `data-api-url` attribute in `rolodex/index.html`. Verify the URL returns a JSON count in a signed-out browser before publishing the page.
5. Submit one labeled test in the native form after publication. Confirm the count and receipt update on the page, the private response row appears, and the email arrives. Delete the test row if it should be excluded from the count.

Each submission is stored before email delivery is attempted. If Google’s sending quota is reached or the mail service temporarily fails, the response remains in the private sheet and the retry trigger checks it again. A retried submission with the same receipt ID does not increment the count a second time.
