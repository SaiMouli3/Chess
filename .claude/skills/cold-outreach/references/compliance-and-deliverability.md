# Compliance and deliverability

The user is the legal sender. This is practical guidance, not legal advice, and
rules change: check current official sources for the recipient's country, and
suggest a lawyer for large or regulated campaigns.

## Every cold email

- Real sender name and address, honest subject
- A simple opt-out line, such as "Not interested? Tell me and I won't email again."
- The sender's **valid postal address** (US law requires it)
- Opt-outs honoured at once and permanently

## By place

- **US (CAN-SPAM)**: allowed without prior consent if the points above are met.
- **UK and EU (GDPR, ePrivacy)**: rules differ by country. The pitch must be
  relevant to the person's job, and you must be able to say where the data came
  from. UK sole traders count as individuals and generally need consent. Germany
  generally needs prior consent even for business email.
- **Canada (CASL)**: consent is needed, though a published business address can
  imply it when the message fits their role.
- **India and elsewhere**: look up the current rules first.

If you don't know the recipient's country, find out before sending.

## Do-not-contact list

Keep one list of opt-outs, customers, competitors and anyone the user names.
Check it before researching, writing and sending. A domain covers everyone there.

## Before the first campaign

1. Use a **separate sending domain**, not the main company domain.
2. Set up SPF, DKIM and DMARC.
3. Warm the mailbox for 2 to 4 weeks.
4. Verify every address.
5. Start at 10 to 20 emails a day per mailbox and add about 5 a day. Treat 50
   as a ceiling.
6. Send on weekdays, 08:00 to 17:00 in the recipient's time zone.
7. Use plain text, with no attachments and no open or click tracking.

Stop if bounces pass about 3%, or on any run of spam complaints, and fix the list
first. Say clearly when the user isn't ready to send yet.
