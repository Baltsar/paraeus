# Security

Paraeus handles people's health records, so a security problem here can hurt someone. Thank you for reporting it privately.

## How to report

Use **Report a vulnerability** under the repository's **Security** tab. Only the maintainers see the report. Do not open a public issue, and do not put real health data in the report: describe the problem with made-up text.

You get an answer within a week. We fix it, credit you if you want, and publish an advisory once a fix is out.

## What counts

Anything that breaks the promise that nothing leaves the browser without the person's yes, for example:

- a record, a note or a key leaving the browser without a yes, or going somewhere other than the service the person chose;
- masking that misses a personnummer, a phone number, an email address or a postcode it should hide;
- script injection through a pasted note, an export file or a PDF;
- a way around the Content Security Policy;
- anything on the test path's server that stores or logs a note.
