"""Step 1. Two large public models read the practice texts and write down their answers, for the small model to learn from.
Usage: python label.py WORKDIR feeling|gripe     (WORKDIR holds the downloads listed in README.md)"""
import sys, re, random, time, os
import numpy as np, pandas as pd, torch
from transformers import AutoTokenizer, AutoModelForSequenceClassification
os.chdir(sys.argv[1]); which = sys.argv[2]; torch.set_num_threads(int(os.environ.get('THREADS', 2)))
EMOJI = '❤ 😍 🥰 😘 🎉 🥳 😊 🙌 🔥 💯 ✨ 😂 🤣 😭 💀 😅 👍 🙏 😡 🤬 😤 🙄 😒 😞 😢 😔 👎 😩 💔 🤢 🤮 😬 😐 🤡 🤦 😎 🥺 😴 🤔 👀 🥲 🫠 😳 🤷'.split()
def corpus():
    r = random.Random(5); te = pd.read_parquet('te_train.pq'); ge = pd.read_parquet('ge_train.pq')
    out = [('te', t) for t in te.text] + [('ge', t) for t in ge.text]
    lines = [s for d in pd.read_parquet('soda.pq', columns=['dialogue']).dialogue.sample(30000, random_state=5) for u in d for s in re.split(r'(?<=[.!?])\s+', u) if 2 <= len(s.split()) <= 14]
    r.shuffle(lines)
    for s in list(dict.fromkeys(lines))[:36000]:     # made to look like texting
        if r.random() < .7: s = s.lower().rstrip('.')
        if r.random() < .3: s = s.replace("'", '')
        out.append(('chat', s))
    for src, t in r.sample(out, 9000): out.append(('emoji', t[:90] + ' ' + r.choice(EMOJI) * r.choice([1, 1, 2, 3])))
    for e in EMOJI: out += [('emoji', e * k) for k in (1, 2, 3)]
    return pd.DataFrame(out, columns=['src', 'text'])
if __name__ == '__main__':
    d = corpus()
    if which == 'feeling': d.to_parquet('corpus.pq')
    name = 'twitter-roberta-base-sentiment-latest' if which == 'feeling' else 'roberta-base-go_emotions'
    tok = AutoTokenizer.from_pretrained(name); m = AutoModelForSequenceClassification.from_pretrained(name).eval()
    m = torch.ao.quantization.quantize_dynamic(m, {torch.nn.Linear}, dtype=torch.qint8)
    order = np.argsort(d.text.str.len().values); P = np.zeros((len(d), m.config.num_labels), np.float32); t0 = time.time()
    print(which, m.config.id2label, len(d), flush=True)
    with torch.inference_mode():
        for a in range(0, len(d), 64):
            ix = order[a:a + 64]; o = m(**tok([d.text.values[i] for i in ix], return_tensors='pt', padding=True, truncation=True, max_length=56)).logits
            P[ix] = (o.softmax(-1) if which == 'feeling' else o.sigmoid()).numpy()
            if a % 6400 == 0: print(a, round(time.time() - t0), 's', flush=True)
    np.save(which + '.npy', P); print('done', flush=True)
