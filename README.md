# A field guide to your iMessage group chat

See your own iMessage group chat as a field guide. You bring your own Messages file. Everyone turns into a bird based on how they text, with superlatives, moods, a map of who flocks together, and field notes for people who want the numbers.

Your chats stay on your computer. See [SECURITY.md](SECURITY.md) for how, and how to check.

## Use it

1. Open `dist/groupchatter.html` in a current browser. It works with the wifi off.
2. Click **See the sample chat** to look around, or **Use my own chat** and follow the steps for Mac or Windows.
3. When you're done, hit **Erase everything**, then delete the copy of `chat.db` you made.

Messages only saves phone numbers, so to see names, add your contacts too: a vCard export from the Mac Contacts app, or the file starting `31bb7ba8` from an iPhone backup. You can add it any time, or type names in by hand. It's read on your computer like everything else.

`dist/online.html` is the same app built to be hosted as a page on claude.ai. It opens real Messages files too, still in the visitor's own browser. The single file has stronger locks, see [SECURITY.md](SECURITY.md).

The repo and the single file are still called GroupChatter. The name people see on the page is "A field guide to your iMessage group chat".

## Let friends open your guide

Friends don't need a Messages file, so this works on an iPhone.

1. Open your chat, click **Let friends open it**, and save the locked file. The app gives you a password.
2. Either text the file to your friends, or add it to the `guides` folder so it's on the website. See [guides/README.md](guides/README.md).
3. Text them the password. They tap **Open a friend's guide**.

It holds names, counts and the single words in the word clouds for that one chat. No whole texts, phone numbers or contacts file. It's a snapshot, so make a new one to update it.

## It changes with the size of the chat

| Chat | What you get |
|---|---|
| You and one person | Side by side instead of a contest: who texts first, who replies faster, your story so far. Close calls are called even. |
| Small group, 3 to 15 | Superlatives, moods, and a map of who flocks together. |
| Bigger group, 16 to 40 | The same, starting with the people who talk most. Nobody gets called a hater, a lurker or slow, because you barely know half of them. |
| Very big group, 41 to 250 | The mood of the group as a whole, and search boxes to find anyone. No map, because nobody could read it. |
| Hardly any texts | Just who, when and the counts. Anything that would be a guess is left out. |

## What you need

| You have | Can you do it? |
|---|---|
| A Mac that gets your texts | Yes. Copy one file, `chat.db`. |
| A Windows PC and an iPhone | Yes. Make an unencrypted backup, then pick one file from it. Delete the backup after. |
| Only an iPhone | Not your own, because Apple doesn't let any app open the file. You can open a locked guide a friend made. |

## Limits

- 250 people per chat at most. Past 40, the guide shows the group as a whole and lets you search for a person.
- Mood comes from a small AI model that runs inside the page, not a mind reader. It misses some sarcasm. How good it is: [train/README.md](train/README.md).
- The word clouds only use words on the app's own list, about 11,000 common ones plus slang. Nicknames and inside jokes won't show up.
- English only for now. Texts in other languages still count toward totals and times, but they aren't scored for mood or quoted.
- Big chats take a moment. One with 195,000 texts, no two alike, opened in about 7 seconds on our test machine. There's a Stop button.
- Checked in Chromium. Opening a locked guide was also checked in WebKit, the engine Safari uses, but not on a real iPhone. Firefox still needs a pass.

## Change it

No packages to install. Edit files in `src/`, then:

```bash
node build.mjs
```

Run the checks. All but the first need Playwright with Chromium.

```bash
node test/engine.test.mjs
```

```bash
node test/leak.test.mjs
```

```bash
python3 test/make_fixture.py /tmp/gc-fixture && node test/import.test.mjs /tmp/gc-fixture
```

```bash
node test/locked.test.mjs /tmp/gc-fixture
```

```bash
node test/privacy.test.mjs
```

This one opens 14 chats, from two people with five texts to a group of 120, on three screens:

```bash
python3 test/make_sizes.py /tmp/gc-sizes && node test/sizes.test.mjs /tmp/gc-sizes
```

The fake databases need an empty folder. They won't touch one that already has your files in it.

One extra check reads five real Apple-format samples. They belong to [imessage-exporter](https://github.com/ReagentX/imessage-exporter), which has its own licence, so they aren't included. To run it, copy that project's `imessage-database/test_data/typedstream` samples into `test/typedstream`.

| Where | What |
|---|---|
| `src/engine/` | Reads the file and does the counting. The only place that ever sees a text. |
| `src/ui/` | Everything you look at. Names and words for the awards are in `copy.js`. |
| `src/engine/lexicon.js` | The slang list, about 130 terms, and `EXTRA`, about 280 more words that only count toward the word clouds. Add to them when they get old, which will be soon. |
| `src/engine/mood.js` | Runs the mood model. Its weights are in `model.js`, made by the scripts in `train/`. |

## Host it

GitHub Pages can host it. In the repo, go to **Settings > Pages** and set **Source** to **GitHub Actions**. After that, every change to `main` publishes the app, plus any locked guides in `guides/`, on its own. The steps are in `.github/workflows/pages.yml`.

- A private repo needs a paid GitHub plan for this. The site itself is public either way.
- GitHub Pages ignores `dist/_headers`. See [SECURITY.md](SECURITY.md) for what that changes.

On a host that supports custom headers, use the ones in `dist/_headers`. Put it on its own address with nothing else there.

The two fonts, Vollkorn and Alegreya Sans, are free to use under the Open Font License. See `src/fonts/LICENSES.txt`.
