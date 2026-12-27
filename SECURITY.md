# How GroupChatter keeps chats private

**Short version:** the app has nowhere to send your chats. There is no server, no account and no tracking, and the browser is told to refuse every internet request the page makes.

No outside firm has audited this. Everything below is our own work and our own testing.

## What protects you

| Risk | What we did | How to check |
|---|---|---|
| Chats get uploaded | The page carries a rule the browser enforces: no internet requests of any kind. It also runs in a locked frame that can't open tabs or move the page. | Turn off wifi and use it. Or press "Try to leak something" on the privacy page. |
| Someone slips in bad code | Only our two scripts can run, checked by fingerprint. A contact named `<img onerror=...>` shows up as plain text. | `test/import.test.mjs` loads that exact name. |
| A code package goes rogue | There are none. We wrote the file reader too. | Search the file for `http`. You'll find two: a label every drawing needs, and the fake address the leak test aims at. |
| Texts leak from the reader to the page | One sealed part of the app opens the file. Its results pass a gate that allows only numbers, names, and single words from our own lists (slang, plus about 11,000 common words for the word clouds). Anything else stops the whole result. | `src/engine/worker.js`. |
| It reads more than you wanted | You pick one of three settings, a start date, and one chat. Words in other chats are never opened. | See the table below. |
| Data left behind | No cookies or browser storage; the frame blocks both. The only files it makes are ones you click to save. Erase button, plus a 30 minute idle wipe once your chats are loaded. | Close the tab, open it again, it's blank. |
| A broken or hostile file | The reader has size and depth limits and stops when something looks wrong. It can't write to your file. A long read has a Stop button. | `test/engine.test.mjs` |
| Copying to a spreadsheet | Names that could run as a formula are made harmless first, even if they hide behind a quote mark or an invisible letter. | `test/privacy.test.mjs` |
| One person's texts shown as someone else's | Phone numbers are matched with their country code, and two contacts with the same name stay two people. | `test/engine.test.mjs` |
| A friend's guide that isn't what it seems | After the password opens it, its contents are checked piece by piece before anything is drawn. | `test/locked.test.mjs` |

## The online page is locked differently

`dist/online.html` is the copy hosted on claude.ai. Files are still opened in the visitor's browser and never uploaded, and the same sealed reader and exit gate are used. Three things are weaker than in the single file:

- **Scripts aren't checked by fingerprint.** claude.ai adds its own scripts to the page, so we can't limit it to only ours.
- **The outer frame belongs to claude.ai.** We rely on its frame to stop new tabs and to stop the page being moved elsewhere.
- **Comments are saved by claude.ai.** They can include the part of the page they point to, so don't comment on your own guide.

If any of that matters to you, use the single file with the wifi off.

## If it's hosted on GitHub Pages

This is the single file, so the main locks still apply: no internet requests, scripts checked by fingerprint, and the locked frame. Those rules are written inside the page. Two things differ from opening it on your own computer:

- **The extra headers aren't sent.** GitHub Pages doesn't allow custom ones, so `dist/_headers` has no effect. The main loss is that another website could show this page inside its own.
- **GitHub logs visitors' IP addresses.** It sees that someone opened the page, never their chats.

## The three settings

| | Just the numbers | The gist (default) | Receipts |
|---|---|---|---|
| Who, when, reactions | Yes | Yes | Yes |
| The words | Never opened | Read once, scored, dropped | Read once, scored, dropped |
| Common words, for the word clouds | No | Counted one at a time | Counted one at a time |
| Quotes | No | No | A few short ones, until you close the tab |

Receipts never quotes a text with a phone number, email, link, address or long number in it, one that was unsent, one it can't read because it's in another language, or one about illness, loss or a crisis. Parts of that filter are word lists, so it can miss something. With just two people, quotes from a chat that has ended stay hidden until you ask for them. Names can be shown as initials or hidden in any setting.

The word clouds only use words on the app's own list that were in at least 3 texts, and skip texts about illness, loss or a crisis. The order words were said in is thrown away. A common word can still be personal to your group, so look before you share a screenshot. With names set to initials or hidden, names are kept out of the clouds too: everyone in your chats, plus about 430 common first names. Names that are also everyday words, like Hope or Summer, stay.

A contact saved as a phone number or an email is treated as having no name, so the number isn't shown.

Mood comes from a small AI model built into the file. It runs inside the sealed reader, so no text goes to an AI company.

## Locked guides

**Let friends open it** saves a scrambled copy of one finished guide. Nothing is sent: you save the file and decide where it goes.

| | |
|---|---|
| What's in it | Names as shown on your screen, birds, awards, and the counts for 30 days, 6 months, a year and all time. The single words in the word clouds, slang and top emoji too, unless you chose Just the numbers. |
| What's never in it | Texts, quotes, phone numbers, emails, your contacts file, your other chats. |
| The lock | AES-256-GCM. The key comes from the password through PBKDF2 (SHA-256, 600,000 rounds). |
| The password | 16 random characters picked by the app, about 79 bits. You can't choose your own, because a public file can be guessed at forever and made-up passwords get guessed. |

If you put one on a public website or repo:

- **Anyone can download the locked file.** Only the password protects it. They can also see that a guide exists, when it was added, and roughly how big it is.
- **You can't take it back.** Deleting it doesn't remove it from the repo's history or from anyone who saved it. A new password only protects the new file.
- **Whoever controls the GitHub account controls the page.** They could change it to steal passwords. Turn on two-factor sign-in.

Texting the file to friends instead avoids all three.

## What we tested

- **Leak test.** 32 ways to send data out, tried from inside the running app with a listener waiting. On an ordinary page 29 of the 32 arrived. From GroupChatter, none did. Ten more tries from inside the sealed reader and four ways of moving the page elsewhere also failed.
- **Import test.** A fake Messages file with marker text in every message, run in all three settings on both the single file and the online page. In the first two, no message text appeared anywhere on the page.

- **Online page.** The 32-way leak test covers the single file only. For the online page we ran the 11 tries built into the privacy page, in a test copy of the claude.ai viewer. All 11 were blocked.

- **Privacy test.** Names switched off, tables copied out, and half an hour away, each checked in a real browser with awkward names and people who aren't in the contacts.
- **Attack review.** We had an AI agent attack the app with hostile files, names and guides. It found no way to get chats off the computer. It did find mix-ups between people, quotes that should have been skipped and files that froze the page. Those are fixed and most have a permanent test. This isn't a substitute for an outside review.

- **Locked guide test.** Made from the same fake file, then unlocked with separate code to look for texts, quotes, numbers and emails. None were there. A wrong password and a file changed by one bit both failed to open. A contacts file in `guides/` stops the build.

All of it ran in Chromium. We also opened a locked guide in WebKit, the engine Safari uses, but not on a real iPhone.

## What this can't protect you from

- **A computer that already has malware.** It can read your Messages file with or without us.
- **Browser extensions.** Some can see every page you open. Use a private window.
- **The copy you made.** `chat.db` on your Desktop is your whole text history. Delete it and empty the Trash. The same goes for an unencrypted iPhone backup.
- **Screenshots and shared pages.** Hide names first.
- **A fake version of this app.** Only open a copy you got from someone you trust. `node build.mjs` prints a fingerprint you can compare.

## Known gaps

- Browsers have no page rule that covers direct browser-to-browser calls (WebRTC), so the app removes that feature when it starts instead. The test confirms it's gone.
- "Address hints" (preconnect and dns-prefetch) can let a page look up a web address even with these rules on. Hostile code would have to be running first, which the fingerprint check is there to stop. Our test browser ignored these hints even on an ordinary page, so we couldn't confirm either way.
- Memory is cleared by shutting the reader down. We can't prove the computer has overwritten every trace.

## Before a public launch

1. Get an outside security review.
2. Test Safari and Firefox.
3. Publish the code and the fingerprint of each version.
4. Host it on its own address with the headers in `dist/_headers`, and no analytics.
