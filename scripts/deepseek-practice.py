"""Build numeric exercise specifications offline with a loopback llama.cpp server.
Usage: python scripts/deepseek-practice.py > /tmp/rafeeq-deepseek.json
Model: bartowski/DeepSeek-R1-Distill-Qwen-1.5B-GGUF Q4_K_M
SHA256 1741e5b2d062b07acf048bf0d2c514dadf2a48f94e2b4aa0cfe069af3838ee2f
"""
import json
import sys
import urllib.request

BASE = "http://127.0.0.1:18141"
def request(path, data=None):
    req = urllib.request.Request(BASE + path, data and json.dumps(data).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=180) as response:
        return json.load(response)

model = request("/v1/models")["data"][0]["id"]
if "deepseek-r1-distill-qwen" not in model.lower():
    raise RuntimeError("Expected DeepSeek-R1-Distill-Qwen")
tasks = [
    "Charge crosses a conductor in two opposite directions. Pick positive net current, interval length and reverse current.",
    "Two phases of a current pulse. Pick the lower current, the extra current and half-duration.",
    "Two opposite torques balance a lever. Choose load in units of the effort arm, effort arm length and load arm length.",
    "A lever is shortened and the force adjusted. Choose the factor for the force, new arm length, and lost length.",
    "Binomial expansion of (x-b)^n. Choose exponent minus four, positive b and number of factors contributing a constant.",
    "Successive coefficients in (x+b)^n. Choose exponent offset, constant and lower index."
]
result = []
for i, task in enumerate(tasks):
    rows = []
    for seed in range(6):
        prompt = ("<｜begin▁of▁sentence｜><｜User｜>Design varied exercises for a high school test. " + task +
                  " Output 16 distinct integer triples as JSON in increasing difficulty. "
                  "Do not use these earlier triples: " + str(rows) +
                  "<｜Assistant｜><think>\n</think>\n")
        grammar = ('root ::= "[" ' + ' "," '.join(["item"]*16) + ' "]"\n'
                   'item ::= "[" [2-9] "," [2-9] "," [2-5] "]"')
        response = request("/completion", dict(prompt=prompt, grammar=grammar, n_predict=240,
                            temperature=1.15, seed=405+i*10+seed, repeat_penalty=1.06))
        for row in json.loads(response["content"]):
            a,b,c = row
            if row in rows or a==b or (i==2 and b==c) or (i==5 and a+5==b*c-c):
                continue
            rows.append(row)
        if len(rows)>=12:
            break
    if len(rows)<12:
        raise RuntimeError("Insufficient distinct parameter sets")
    result.append(rows[:12])
    print(task[:30],len(rows),file=sys.stderr)
print(json.dumps(result,separators=(',',':')))
