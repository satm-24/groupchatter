"""Step 2. Trains the small model on the answers from step 1 plus the human labels, and writes src/engine/model.js.
Usage: python train.py WORKDIR [--save]"""
import sys, os, re, json, subprocess, base64, time, collections
import numpy as np, pandas as pd, torch, torch.nn as nn, torch.nn.functional as F
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.dirname(here); os.chdir(sys.argv[1])
torch.manual_seed(3); np.random.seed(3); torch.set_num_threads(4)
D, K, WORDS, BUCKETS, EPOCHS = 48, 96, 11000, 512, int(os.environ.get('EPOCHS', 7))
# Feelings that count as complaining or having a go at someone. Sadness, fear, grief and remorse are left out on purpose.
GRIPE = [2, 3, 9, 10, 11]   # anger, annoyance, disappointment, disapproval, disgust

# The same model's answers also say how a text feels, and it learned from casual comments, so it helps on chat-like lines.
GOOD = [0, 1, 4, 5, 13, 15, 17, 18, 20, 21, 23]; BAD = [2, 3, 9, 10, 11, 12, 14, 16, 19, 24, 25]; FLAT = [6, 7, 8, 22, 26, 27]
def side(labels):   # what people said: 0 bad, 1 neither, 2 good, or -1 if they picked both
    l = set(labels); g, b = bool(l & set(GOOD)), bool(l & set(BAD)); return -1 if g and b else 2 if g else 0 if b else 1

def split(texts):
    p = subprocess.run(['node', here + '/split.mjs'], input='\n'.join(json.dumps(t) for t in texts), capture_output=True, text=True, check=True)
    return [json.loads(l) for l in p.stdout.split('\n')]
def bucket(w):   # words the model has never met share a slot by their first four letters
    h = 7
    for c in w[:4]: h = (h * 31 + ord(c)) % 65521
    return h % BUCKETS
corpus = pd.read_parquet('corpus.pq'); te = pd.read_parquet('te_train.pq'); ge = pd.read_parquet('ge_train.pq')
feel = np.load('feeling.npy'); emo = np.load('gripe.npy')
gripe = emo[:, GRIPE].max(1).clip(0, 1)
n1, n2 = len(te), len(ge)
both = np.stack([emo[:, k].max(1) for k in (BAD, FLAT, GOOD)], 1); both /= both.sum(1, keepdims=True); feel = .5 * feel + .5 * both; eye = np.eye(3, dtype=np.float32)
feel[:n1] = .5 * feel[:n1] + .5 * eye[te.label.values]
said = np.array([side(l) for l in ge.labels]); has = np.where(said >= 0)[0]; feel[n1 + has] = .5 * feel[n1 + has] + .5 * eye[said[has]]
human = np.array([bool(set(l) & set(GRIPE)) for l in ge.labels], np.float32); gripe[n1:n1 + n2] = .4 * gripe[n1:n1 + n2] + .6 * human
toks = split(corpus.text); count = collections.Counter(t for x in toks for t in x)
vocab = [w for w, c in count.most_common(WORDS) if c >= 3]; at = {w: i + 1 for i, w in enumerate(vocab)}; V = len(vocab) + 1
MAX = 40
def ids(tt):
    X = np.zeros((len(tt), MAX), np.int64)
    for i, t in enumerate(tt):
        r = [at.get(w) or V + bucket(w) for w in t]; X[i, :len(r)] = r
    return torch.from_numpy(X)
class Net(nn.Module):
    def __init__(s):
        super().__init__(); s.e = nn.Embedding(V + BUCKETS, D, padding_idx=0); nn.init.normal_(s.e.weight, 0, .1); s.c = nn.Conv1d(D, K, 3, padding=1); s.o = nn.Linear(2 * K, 4)
    def forward(s, x):
        m = (x > 0).float(); x = x[:, :max(1, int(m.sum(1).max()))]; m = m[:, :x.shape[1]].unsqueeze(1)
        if s.training: x = torch.where((torch.rand(x.shape) < .06) & (x > 0), V + torch.randint(0, BUCKETS, x.shape), x)
        h = F.relu(s.c(F.dropout(s.e(x), .25, s.training).transpose(1, 2))) * m
        return s.o(F.dropout(torch.cat([h.max(2).values, h.sum(2) / m.sum(2).clamp(min=1)], 1), .4, s.training))
def recall(y, p, n): return np.mean([(p[y == k] == k).mean() for k in range(n)])
def f1(y, p): tp = (y & p).sum(); return 2 * tp / max(1, y.sum() + p.sum())
def out(net, X): net.eval(); return torch.cat([net(X[a:a + 2048]) for a in range(0, len(X), 2048)]).detach().numpy()
X = ids(toks); Y = torch.from_numpy(feel); Z = torch.from_numpy(gripe)
vt, vg, tt, tg = (pd.read_parquet(f) for f in ('te_validation.pq', 'ge_validation.pq', 'te_test.pq', 'ge_test.pq'))
XV, XG = ids(split(vt.text)), ids(split(vg.text)); gv = np.array([bool(set(l) & set(GRIPE)) for l in vg.labels])
net = Net(); B = 256; steps = EPOCHS * (len(X) // B); opt = torch.optim.AdamW(net.parameters(), 3e-3, weight_decay=.01); sch = torch.optim.lr_scheduler.OneCycleLR(opt, 4e-3, steps + 1); t0 = time.time()
lens = (X > 0).sum(1).numpy()
for ep in range(EPOCHS):
    net.train(); order = np.random.permutation(len(X)); order = np.concatenate([c[np.argsort(lens[c])] for c in np.array_split(order, len(X) // (B * 40))]); batches = [order[a:a + B] for a in range(0, len(order) - B, B)]; np.random.shuffle(batches)
    for b in batches:
        o = net(X[b]); loss = -(Y[b] * o[:, :3].log_softmax(1)).sum(1).mean() + F.binary_cross_entropy_with_logits(o[:, 3], Z[b]); opt.zero_grad(); loss.backward(); opt.step(); sch.step()
    a, g = out(net, XV), out(net, XG); print(ep, round(float(loss), 3), 'dev feeling recall %.3f' % recall(vt.label.values, a[:, :3].argmax(1), 3), 'dev gripe F1 %.3f' % max(f1(gv, g[:, 3] > c) for c in np.arange(-2.5, 1, .1)), round(time.time() - t0), 's', flush=True)
cut = max(np.arange(-2.5, 1, .1), key=lambda c: f1(gv, out(net, XG)[:, 3] > c)); print('gripe cut-off from dev set', round(float(cut), 2), 'vocab', V)
# Left alone, the model says "neither" too often, because most practice texts are. Two nudges, picked on the practice exams, even that out.
sg = np.array([side(l) for l in vg.labels]); A, G = out(net, XV)[:, :3], out(net, XG)[:, :3]
even = lambda b, g: (recall(vt.label.values, (A + [b, 0, g]).argmax(1), 3) + recall(sg[sg >= 0], (G + [b, 0, g])[sg >= 0].argmax(1), 3)) / 2
print('dev balance before %.3f' % even(0, 0)); nb, ng = max(((b, g) for b in np.arange(-.5, 2, .1) for g in np.arange(-.5, 2, .1)), key=lambda x: even(*x)); print('after %.3f' % even(nb, ng), 'nudges', round(nb, 1), round(ng, 1))
with torch.no_grad(): net.o.bias[0] += nb; net.o.bias[2] += ng
if '--save' in sys.argv:
    parts, meta = [], {}
    for k, w in [('E', net.e.weight), ('C', net.c.weight), ('O', net.o.weight)]:
        w = w.detach().numpy(); s = float(np.quantile(np.abs(w), .9999)) / 127 if k == 'E' else float(np.abs(w).max()) / 127; meta[k] = s; parts.append(np.clip(np.round(w / s), -127, 127).astype(np.int8).tobytes())
    meta.update(d=D, k=K, buckets=BUCKETS, cut=round(float(cut), 2), cb=[round(float(x), 4) for x in net.c.bias], ob=[round(float(x), 4) for x in net.o.bias])
    js = '/* The mood model\'s word list and weights. Made by train/train.py. Don\'t edit by hand. */\nconst PD_MODEL = ' + json.dumps({**meta, 'words': ' '.join(vocab), 'data': base64.b64encode(b''.join(parts)).decode()}, ensure_ascii=False) + ';\n'
    open(root + '/src/engine/model.js', 'w').write(js); print('model.js', len(js) // 1024, 'KB')
    json.dump({'te': [[int(l), t] for l, t in zip(tt.label, tt.text)], 'ge': [[int(bool(set(l) & set(GRIPE))), t] for l, t in zip(tg.labels, tg.text)]}, open('heldout.json', 'w'))
