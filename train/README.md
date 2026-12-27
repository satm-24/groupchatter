# How the mood model was made

You don't need any of this to use or build the app. It's here so anyone can check the work or redo it.

**In short:** two big public AI models read about 134,000 practice texts and wrote down how each one felt. A small model then learned to copy them, plus the answers people had given by hand. The small one is what ships in `src/engine/model.js`. It runs on your phone, inside the sealed reader. The big ones are hundreds of MB each, too heavy for a phone.

No real group chats were used. The app never learns from yours.

## What it answers

For each text: is it happy, neither or bad, and is it a complaint? A complaint means anger, annoyance, disappointment, disapproval or disgust. Sadness, fear, grief and regret don't count, so nobody wins Certified hater for a bad week.

Slang gets a nudge from the app's own list, because the model is too old to know most of it. A few sayings like "not bad" and "I'm dead" are handled by hand, and a bare "ok" or "yes" counts as neither. Texts about illness, loss or a crisis are skipped.

## How good it is

Measured on texts it never practised on. "Before" is the word list the app used until now.

| Test | Before | Now |
|---|---|---|
| Happy, neither or bad: 172 made-up chat texts | 74% right | 91% right |
| Happy, neither or bad: 12,284 public tweets | 54% right | 61% right |
| Complaints found: 5,427 public comments | 38% | 67% |
| Of the comments it calls complaints, really are | 40% | 49% |

Two things to know:

- **The 91% is on the kind side.** We wrote those texts ourselves. The first 102 also helped us spot weak slang, which we then fixed. The other 70 were scored without any tuning on them, and came out at 91% too (before: 67%).
- **It's still wrong a lot on single texts.** Tweets are harder than group chats, but don't expect better than "usually right". Over hundreds of texts the misses mostly even out, and that's what the awards use.

## Where the practice data came from

| What | Used for | Licence |
|---|---|---|
| [twitter-roberta-base-sentiment-latest](https://huggingface.co/cardiffnlp/twitter-roberta-base-sentiment-latest) | Teacher for happy, neither, bad | CC BY 4.0 |
| [roberta-base-go_emotions](https://huggingface.co/SamLowe/roberta-base-go_emotions) | Teacher for complaints, and a second opinion on happy, neither, bad | MIT |
| [tweet_eval](https://huggingface.co/datasets/cardiffnlp/tweet_eval), sentiment part | Tweets labelled by people | [CC BY 3.0](https://huggingface.co/datasets/cardiffnlp/tweet_eval), plus Twitter terms |
| [go_emotions](https://huggingface.co/datasets/google-research-datasets/go_emotions) | Reddit comments labelled by people | Apache 2.0 |
| [soda](https://huggingface.co/datasets/allenai/soda) | Everyday chat lines, made to look like texting | CC BY 4.0 |

## Redo it

Needs Python with `torch transformers pandas pyarrow numpy`, plus Node. Put these in one folder: both teacher models (each in a folder with its own name), `te_train.pq`, `te_validation.pq`, `te_test.pq` from tweet_eval's sentiment part, `ge_train.pq`, `ge_validation.pq`, `ge_test.pq` from go_emotions (simplified), and `soda.pq` from soda.

1. `python train/label.py FOLDER feeling`, then the same with `gripe`. About 20 minutes on 4 cores.
2. `python train/train.py FOLDER --save`. Writes `src/engine/model.js`.
3. `node train/check.mjs FOLDER`. Scores it on texts it never saw.
4. `node build.mjs`.
