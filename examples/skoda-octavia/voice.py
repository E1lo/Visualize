"""Ukrainian narration for the lesson, made offline.

Needs: pip install onnxruntime numpy; ffmpeg; node; and the Piper voice
uk_UA-ukrainian_tts-medium (CC0). Usage:
  python3 voice.py <voice.onnx> <out.json> [speaker 0-2]
"""
import base64, json, os, subprocess, sys, tempfile, unicodedata, wave
from concurrent.futures import ThreadPoolExecutor
import numpy as np, onnxruntime as ort

model, out, sid = sys.argv[1], sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 0
here = os.path.dirname(os.path.abspath(__file__))
lines = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", f"""
import {{ TOUR, ASSEMBLIES, SCENARIOS }} from {json.dumps('file://' + here + '/data.mjs')};
const o = {{}};
TOUR.forEach((s, i) => (o['tour' + i] = s.say)); ASSEMBLIES.forEach((a) => (o['part-' + a.id] = a.say));
SCENARIOS.forEach((s) => s.steps.forEach((t, i) => (o[s.id + i] = t.say))); console.log(JSON.stringify(o));"""]))
ids = json.load(open(model + ".json"))["phoneme_id_map"]
opt = ort.SessionOptions(); opt.intra_op_num_threads = 1
tts = ort.InferenceSession(model, opt)

def clip(item):
    key, text = item
    seq = [1, 0]
    for c in unicodedata.normalize("NFD", text.lower()).replace("\u2019", "'"):
        if c not in ids: raise SystemExit(f"{key}: the voice has no symbol {c!r}")
        seq += [ids[c][0], 0]
    seq.append(2)
    a = tts.run(None, {"input": np.array([seq], np.int64), "input_lengths": np.array([len(seq)], np.int64), "scales": np.array([0.5, 1.04, 0.6], np.float32), "sid": np.array([sid], np.int64)})[0].squeeze()
    a = np.concatenate([np.zeros(2205), a / max(0.01, np.abs(a).max()) * 0.88, np.zeros(3300)])
    with tempfile.TemporaryDirectory() as d:
        w = wave.open(d + "/a.wav", "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(22050); w.writeframes((a * 32767).astype(np.int16).tobytes()); w.close()
        subprocess.check_call(["ffmpeg", "-v", "error", "-i", d + "/a.wav", "-b:a", "40k", d + "/a.mp3"])
        return key, {"text": text, "sec": round(len(a) / 22050, 2), "mp3": base64.b64encode(open(d + "/a.mp3", "rb").read()).decode()}

with ThreadPoolExecutor(4) as p: clips = dict(p.map(clip, lines.items()))
json.dump(clips, open(out, "w"), ensure_ascii=False, indent=0)
print(len(clips), "clips", round(sum(c["sec"] for c in clips.values())), "s", os.path.getsize(out) // 1024, "KB")
