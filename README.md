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

## What you need

| You have | Can you do it? |
|---|---|
| A Mac that gets your texts | Yes. Copy one file, `chat.db`. |
| A Windows PC and an iPhone | Yes. Make an unencrypted backup, then pick one file from it. Delete the backup after. |
| Only an iPhone | No. The file is on the phone, but Apple doesn't let any app open it. |

## Limits

- 15 people per chat at most.
- Mood is a word and emoji score, not a mind reader. It misses sarcasm.
- English only for now.
- Checked in Chromium only. Safari and Firefox still need a pass before you share it widely.

## Change it

No packages to install. Edit files in `src/`, then:

```bash
node build.mjs
```

Run the checks. The last two need Playwright with Chromium.

```bash
node test/engine.test.mjs
```

```bash
node test/leak.test.mjs
```

```bash
python3 test/make_fixture.py /tmp/gc-fixture && node test/import.test.mjs /tmp/gc-fixture
```

The fake database needs an empty folder. It won't touch one that already has your files in it.

One extra check reads five real Apple-format samples. They belong to [imessage-exporter](https://github.com/ReagentX/imessage-exporter), which has its own licence, so they aren't included. To run it, copy that project's `imessage-database/test_data/typedstream` samples into `test/typedstream`.

| Where | What |
|---|---|
| `src/engine/` | Reads the file and does the counting. The only place that ever sees a text. |
| `src/ui/` | Everything you look at. Names and words for the awards are in `copy.js`. |
| `src/engine/lexicon.js` | The slang list, about 130 terms. Add to it when it gets old, which will be soon. |

## Host it

GitHub Pages can host it. In the repo, go to **Settings > Pages** and set **Source** to **GitHub Actions**. After that, every change to `main` publishes `dist/groupchatter.html` on its own. The steps are in `.github/workflows/pages.yml`.

- A private repo needs a paid GitHub plan for this. The site itself is public either way.
- GitHub Pages ignores `dist/_headers`. See [SECURITY.md](SECURITY.md) for what that changes.

On a host that supports custom headers, use the ones in `dist/_headers`. Put it on its own address with nothing else there.

The two fonts, Vollkorn and Alegreya Sans, are free to use under the Open Font License. See `src/fonts/LICENSES.txt`.
