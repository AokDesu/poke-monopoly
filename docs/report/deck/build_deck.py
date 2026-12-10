"""Build the 12-slide Poke Monopoly deck (.pptx with speaker notes).

Usage: python build_deck.py OUT.pptx
Speaker notes come from ../slide-script.md (spoken paragraph, then sources).
Every number on a slide is quoted from ../final-report.md or ../spend-summary.md.
"""
import re, sys, pathlib
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR

HERE = pathlib.Path(__file__).parent
INK, INK2 = "15264A", "44557A"
TINT, PANEL, LINE, LIP = "EEF4FF", "FFFFFF", "D5E0F2", "B7C6E3"
RED, REDLIP, GOLD, GRASS, GRASSD, SKY, SKYLOW = "D3301F", "8F1A10", "FFC928", "7FD05A", "4F9E34", "4FB8F5", "CDEEFF"
ORANGE = "F07A24"
DISPLAY, BODY = "Fredoka", "Nunito"

def rgb(h): return RGBColor.from_string(h)

prs = Presentation()
prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
BLANK = prs.slide_layouts[6]

def box(s, x, y, w, h, fill=PANEL, line=LINE, r=0.12, lw=1.5, shadow=None):
    sh = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    sh.adjustments[0] = min(0.5, r / min(w, h))
    if fill: sh.fill.solid(); sh.fill.fore_color.rgb = rgb(fill)
    else: sh.fill.background()
    if line: sh.line.color.rgb = rgb(line); sh.line.width = Pt(lw)
    else: sh.line.fill.background()
    sh.shadow.inherit = False
    return sh

def text(s, x, y, w, h, t, size=16, font=BODY, bold=False, color=INK, align="l", anchor="t", spacing=1.05):
    tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame; tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = {"t": MSO_ANCHOR.TOP, "m": MSO_ANCHOR.MIDDLE, "b": MSO_ANCHOR.BOTTOM}[anchor]
    lines = t if isinstance(t, list) else [t]
    for i, ln in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = {"l": PP_ALIGN.LEFT, "c": PP_ALIGN.CENTER, "r": PP_ALIGN.RIGHT}[align]
        p.line_spacing = spacing
        if i: p.space_before = Pt(size * 0.35)
        r = p.add_run(); r.text = ln
        r.font.size = Pt(size); r.font.name = font; r.font.bold = bold; r.font.color.rgb = rgb(color)
    return tb

def pill(s, x, y, w, t, fill=GOLD, color=INK, h=0.38, size=13):
    box(s, x, y, w, h, fill=fill, line=None, r=h / 2)
    text(s, x, y, w, h, t, size=size, font=DISPLAY, bold=True, color=color, align="c", anchor="m")

def bigstat(s, x, y, w, num, label, color=INK, fill=PANEL, nsize=40, lsize=14, h=1.5):
    box(s, x, y, w, h, fill=fill, line=LINE, lw=2)
    text(s, x + 0.2, y + 0.14, w - 0.4, 0.75, num, size=nsize, font=DISPLAY, bold=True, color=color)
    text(s, x + 0.2, y + 0.14 + nsize / 72 * 1.25, w - 0.4, h - 0.9, label, size=lsize, color=INK2)

def base(n, tag, title, part=None, source=""):
    s = prs.slides.add_slide(BLANK)
    bg = s.background.fill; bg.solid(); bg.fore_color.rgb = rgb(TINT)
    band = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, prs.slide_width, Inches(0.16))
    band.fill.solid(); band.fill.fore_color.rgb = rgb(SKY); band.line.fill.background()
    pill(s, 0.6, 0.42, 0.95 + (0.0 if not part else 0), f"S{n:02d}", fill=INK, color="FFFFFF")
    ex = 1.7
    text(s, ex, 0.46, 6, 0.3, tag.upper(), size=12, font=BODY, bold=True, color=INK2)
    if part:
        pc = GRASS if "Part C" in part else SKY
        pill(s, 11.0, 0.42, 1.75, part, fill=pc, size=12)
    text(s, 0.6, 0.95, 12.1, 0.9, title, size=30, font=DISPLAY, bold=True, anchor="t")
    text(s, 0.6, 7.05, 10.5, 0.25, source, size=11, color=INK2)
    text(s, 11.2, 7.05, 1.55, 0.25, f"{n} / 12", size=11, color=INK2, align="r")
    return s

def img(s, name, x, y, w):
    return s.shapes.add_picture(str(HERE / "frames" / name), Inches(x), Inches(y), width=Inches(w))

def notes_for():
    raw = (HERE.parent / "slide-script.md").read_text()
    out = {}
    for blk in re.split(r"\n## S(?=\d\d )", raw)[1:]:
        n = int(blk[:2])
        body = blk.split("\n", 1)[1]
        spoken = re.search(r"\*\*Visual:\*\*.*?\n\n(.*?)\n\n\*\*Evidence:\*\*(.*)", body, re.S)
        ev = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", spoken.group(2)).strip()
        out[n] = spoken.group(1).strip() + "\n\nSources: " + ev
    return out

# ---- S01 -------------------------------------------------------------
s = base(1, "CSC493/691 · Intelligent Systems · Final presentation", "Auditable AI rivals in a web board game", source="Spec §1 · Part D · spend summary")
text(s, 0.6, 1.85, 6.4, 0.5, "โปเก โมโนโพลี", size=24, font=BODY, bold=True, color=RED)
text(s, 0.6, 2.5, 6.0, 1.7, ["Can an AI rival make interesting choices without becoming the referee?",
     "The engine decides what can happen. The model only ranks legal options."], size=19, color=INK)
text(s, 0.6, 4.55, 6.0, 0.8, "24-space board · 2 to 4 seats · local, same-screen or all-AI watch mode", size=15, color=INK2)
bigstat(s, 0.6, 5.3, 2.9, "91.7%", "Offline Jev score, 154 of 168 rows", color=RED, nsize=34, h=1.45)
bigstat(s, 3.7, 5.3, 2.9, "THB 54.32", "Reporting checkouts only; cap THB 1,500", color=INK, nsize=34, h=1.45)
img(s, "board.png", 6.9, 1.7, 5.9)

# ---- S02 -------------------------------------------------------------
s = base(2, "Objectives and hypotheses", "Three questions, one rule: the engine stays the referee", source="Part A · Spec §5")
cards = [("H1 · Fun", "Do keep-or-sell, Ball choice and challenges make players hesitate?", "Protocol exists; human evidence does not establish it.", GOLD),
         ("H2 · Personality", "Do personality, chat and memory change what the AI does?", "Recorded choices separate in designed states.", SKY),
         ("H3 · Engineering", "Can Jev choose legally, on time and in budget, with rules auditable?", "Strongest evidence of the three.", GRASS)]
for i, (h, q, e, c) in enumerate(cards):
    x = 0.6 + i * 4.15
    box(s, x, 2.15, 3.9, 4.45, lw=2)
    box(s, x, 2.15, 3.9, 0.22, fill=c, line=None, r=0.1)
    text(s, x + 0.3, 2.65, 3.3, 0.5, h, size=24, font=DISPLAY, bold=True)
    text(s, x + 0.3, 3.4, 3.3, 1.7, q, size=17)
    text(s, x + 0.3, 5.35, 3.3, 1.1, e, size=15, color=INK2, bold=True)

# ---- S03 -------------------------------------------------------------
s = base(3, "Game loop and shipped scope", "One trip around the board, and what we shipped", source="Spec §§1, 3–4 · limitation L4 · demo build main at b0067b7")
img(s, "board.png", 0.5, 1.75, 5.2)
rows = [("Modes", "Quick, Easy, Normal", "+ Standard, Hard"),
        ("Classes", "Six", "+ Team Rocket, Collector"),
        ("Personalities", "Four", "Four"),
        ("Typed chat", "No", "No"),
        ("Pokémon-for-Pokémon offers", "No", "No")]
x0, cw = 6.0, [2.35, 2.2, 2.2]
box(s, x0, 1.95, sum(cw), 0.62, fill=INK, line=None, r=0.1)
for j, h in enumerate(["", "Evaluated snapshot", "Demo build"]):
    text(s, x0 + sum(cw[:j]) + 0.15, 1.95, cw[j] - 0.2, 0.62, h, size=14, font=DISPLAY, bold=True, color="FFFFFF", anchor="m")
for i, r in enumerate(rows):
    y = 2.65 + i * 0.78
    box(s, x0, y, sum(cw), 0.7, fill=PANEL, line=LINE, r=0.1)
    for j, c in enumerate(r):
        text(s, x0 + sum(cw[:j]) + 0.15, y, cw[j] - 0.2, 0.7, c, size=14, bold=(j == 0), color=(GRASSD if (j == 2 and c.startswith("+")) else INK), anchor="m")
text(s, 6.0, 6.62, 6.8, 0.3, "Snapshot e7cd0e5 evaluated offline. Demo build b0067b7 opens Standard 3 Laps.", size=12, color=INK2)

# ---- S04 -------------------------------------------------------------
s = base(4, "Four runtime responsibilities", "Why rules do not change when a service goes away", source="Spec §§2, 5 · runbook")
parts = [("Engine", "Numbers, random draws, legal actions, what happens next.", RED, "Owns state"),
         ("Jev", "Ranks the legal options from the acting seat's filtered facts. Never sees the whole table.", SKY, "Chooses"),
         ("Haiku", "Writes a short line from public facts only. Screened before it is shown.", GOLD, "Speaks"),
         ("Backup policy", "Takes over if Jev is off, late or below the confidence floor. Line bank replaces speech.", GRASS, "Falls back")]
for i, (h, d, c, t) in enumerate(parts):
    x = 0.6 + i * 3.1
    box(s, x, 2.3, 2.85, 3.1, lw=2)
    box(s, x, 2.3, 2.85, 0.22, fill=c, line=None, r=0.1)
    pill(s, x + 0.25, 2.8, 1.5, t, fill=c, size=12)
    text(s, x + 0.25, 3.4, 2.4, 0.5, h, size=22, font=DISPLAY, bold=True)
    text(s, x + 0.25, 4.0, 2.4, 1.8, d, size=14, color=INK2)
    if i < 3: text(s, x + 2.85, 3.75, 0.25, 0.4, "›", size=26, font=DISPLAY, bold=True, color=INK2, align="c")
text(s, 0.6, 5.85, 12.1, 0.5, "A Haiku line cannot change game state. Both services have their own off switch.", size=16, bold=True)

# ---- S05 -------------------------------------------------------------
s = base(5, "Architecture and stream ownership", "Three streams, one boundary rule", source="AGENTS.md house rules · Spec §§6–9 · team setup")
st = [("Stream A", "Engine rules, replay, simulation, Critic", RED),
      ("Stream B", "Jev, evaluation set, fallback, spend controls", SKY),
      ("Stream C", "Web UI, human testing, demo and report integration", GRASS)]
for i, (h, d, c) in enumerate(st):
    x = 0.6 + i * 4.15
    box(s, x, 2.1, 3.9, 1.9, lw=2)
    box(s, x, 2.1, 0.2, 1.9, fill=c, line=None, r=0.08)
    text(s, x + 0.45, 2.3, 3.3, 0.5, h, size=24, font=DISPLAY, bold=True)
    text(s, x + 0.45, 2.95, 3.3, 1.0, d, size=15, color=INK2)
for x, w, t, f in [(0.6, 3.6, "engine/  no IO, owns every number", RED), (4.55, 3.6, "ai/  server only, holds the keys", SKY), (8.5, 3.6, "web/  browser UI", GRASS)]:
    box(s, x, 4.45, w, 0.75, fill=f, line=None, r=0.14)
    text(s, x, 4.45, w, 0.75, t, size=14, font=DISPLAY, bold=True, align="c", anchor="m", color=("FFFFFF" if f == RED else INK))
text(s, 0.6, 5.35, 12.1, 0.4, "ai/ and web/ never import each other. Review crosses streams.", size=15, color=INK2, bold=True)
text(s, 0.6, 5.9, 12.1, 0.9, "No hidden information goes into ai/ · a rule change updates the spec and tests together · no keys in Git · paid checks ran on people's own hosts, CI and worktrees stayed keyless.", size=14, color=INK2)

# ---- S06 -------------------------------------------------------------
s = base(6, "Live Jev and the G2 difficulty duel", "Hard was not shown to beat Normal", part="Part D · Jev", source="G2 experiment results · Spec §11")
img(s, "jev.png", 0.45, 1.85, 6.1)
text(s, 0.6, 5.5, 5.8, 0.3, "Illustrative layout and probabilities, not a recorded answer.", size=12, color=INK2)
box(s, 6.9, 1.95, 5.85, 4.7, lw=2)
text(s, 7.2, 2.15, 5.3, 0.4, "G2 · 792 live games, two Greedy seats", size=16, font=DISPLAY, bold=True)
text(s, 7.2, 2.7, 5.3, 0.9, "+0.003", size=46, font=DISPLAY, bold=True, color=RED)
text(s, 7.2, 3.5, 5.3, 0.3, "Hard minus Normal score difference", size=13, color=INK2)
ax0, ax1 = 7.4, 12.4  # axis -0.1..+0.1
def X(v): return ax0 + (v + 0.1) / 0.2 * (ax1 - ax0)
bar = box(s, X(-0.049), 4.45, X(0.056) - X(-0.049), 0.34, fill=SKY, line=None, r=0.17)
ln = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(X(0) - 0.015), Inches(4.15), Inches(0.03), Inches(0.95)); ln.fill.solid(); ln.fill.fore_color.rgb = rgb(INK); ln.line.fill.background()
dot = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(X(0.003) - 0.13), Inches(4.5), Inches(0.26), Inches(0.26)); dot.fill.solid(); dot.fill.fore_color.rgb = rgb(RED); dot.line.color.rgb = rgb("FFFFFF")
text(s, X(-0.049) - 0.3, 4.9, 1.3, 0.3, "-0.049", size=12, color=INK2)
text(s, X(0.056) - 0.7, 4.9, 1.3, 0.3, "+0.056", size=12, color=INK2, align="r")
text(s, X(0) - 0.55, 3.9, 1.1, 0.3, "no difference", size=11, color=INK2, align="c")
text(s, 7.2, 5.25, 5.3, 0.3, "95% confidence interval", size=12, color=INK2)
pill(s, 7.2, 5.7, 3.4, "Verdict: ship 2 levels", fill=GRASS, size=14, h=0.45)
text(s, 7.2, 6.25, 5.3, 0.4, "Backup policy made most decisions on both levels.", size=13, color=INK2)

# ---- S07 -------------------------------------------------------------
s = base(7, "Offline Jev accuracy, calibration and separation", "One recording, scored against our acceptable sets", part="Part D · Jev", source="eval/jev calibration report · Part D · jev-1.13.0, 136 fixtures")
bigstat(s, 0.6, 2.0, 3.9, "154 / 168", "Rows acceptable (91.7%), incl. 12 rule-resolved final Sell rows. 0 illegal actions applied.", color=RED, h=2.1)
bigstat(s, 4.7, 2.0, 3.9, "92% · 97.7%", "Acceptable in the two confidence buckets with 20 or more Choice rows. A property of this recording.", h=2.1, nsize=32)
bigstat(s, 8.8, 2.0, 3.95, "18 / 22", "Designed personality splits where raw answers differed. Applied actions differed in 17.", h=2.1)
box(s, 0.6, 4.45, 12.15, 1.5, fill=GOLD, line=None, r=0.15)
text(s, 0.95, 4.75, 11.4, 1.2, ["Counts, not a causal effect size.", "They do not show that players can recognise a personality."], size=20, font=DISPLAY, bold=True)

# ---- S08 -------------------------------------------------------------
s = base(8, "Chat, privacy and written speech", "Zero leaks in the cases tested, one inference remains", part="Part D · Jev", source="Chat results · A2 hidden information · final report")
bigstat(s, 0.6, 1.95, 2.9, "39 · 38", "Intents right of 40, English · Thai", h=1.6, nsize=34)
bigstat(s, 3.7, 1.95, 2.9, "16 / 16", "Adversarial items caught in each language, no ordinary message flagged", h=1.6, nsize=34)
bigstat(s, 6.8, 1.95, 2.9, "0 in 224", "Leaks in constructed chat requests across two seats", h=1.6, nsize=34, color=GRASSD)
bigstat(s, 9.9, 1.95, 2.85, "51", "Unsafe speech strings rejected by the screen", h=1.6, nsize=34)
box(s, 0.6, 3.85, 6.0, 2.4, fill=PANEL, line=ORANGE, lw=3)
pill(s, 0.85, 4.05, 2.6, "Known Shop inference", fill=ORANGE, color="FFFFFF", size=12)
text(s, 0.85, 4.6, 5.5, 2.0, "Utility offers are hidden, but price and item count are public. Without Team Rocket's discount, a 2-coin utility item must be a Potion. No other utility price names one item.", size=15)
box(s, 6.8, 3.85, 5.95, 2.4, fill=PANEL, line=LINE, lw=2)
text(s, 7.05, 4.05, 5.5, 0.4, "What this does not show", size=18, font=DISPLAY, bold=True)
text(s, 7.05, 4.6, 5.5, 2.0, ["No recorded Haiku replies, and live Haiku ran in one crew game only: generated speech is not shown leak-free.", "The zero covers the constructed requests only."], size=15, color=INK2)

# ---- S09 -------------------------------------------------------------
s = base(9, "Policy-only engine and Critic results", "Keyless games: rules and policies, not Jev", part="Part C · policy-only", source="C4 rerun-2 report · C5 Critic policy results")
box(s, 0.6, 1.95, 12.15, 0.55, fill=GRASS, line=None, r=0.12)
text(s, 0.6, 1.95, 12.15, 0.55, "No paid service used. Nothing on this slide measures Jev.", size=16, font=DISPLAY, bold=True, align="c", anchor="m")
bigstat(s, 0.6, 2.75, 3.9, "600", "C4 rerun games finished. 0 illegal actions, 0 invariant failures. Social games committed 370 deals.", h=1.95, color=GRASSD)
bigstat(s, 4.7, 2.75, 3.9, "1,008", "C5 games finished, 504 complete pairs against seeded random, 2 to 4 seats.", h=1.95, color=GRASSD)
bigstat(s, 8.8, 2.75, 3.95, "0 of 7", "Strategies met the dominance rule across every context.", h=1.95, color=GRASSD)
box(s, 0.6, 4.95, 12.15, 1.35, fill=PANEL, line=LINE, lw=2)
text(s, 0.9, 5.15, 11.6, 1.4, ["One interval above zero: using Abilities immediately, with two seats.", "The other 20 intervals include zero, and they are wide."], size=18)

# ---- S10 -------------------------------------------------------------
s = base(10, "Kill switches, budgets and the honest demo", "Either AI can be switched off: tested in the keyless rehearsal", source="Runbook · spend summary · Spec §11 · offline rehearsal of b0067b7 (#325). No freeze tag was created.")
img(s, "badge.png", 0.45, 1.65, 5.7)
text(s, 0.6, 5.0, 5.4, 0.3, "Spend, reporting checkouts only", size=13, bold=True, color=INK2)
box(s, 0.6, 5.35, 5.4, 0.3, fill=LINE, line=None, r=0.15)
box(s, 0.6, 5.35, 5.4 * 0.0362 + 0.12, 0.3, fill=RED, line=None, r=0.15)
text(s, 0.6, 5.78, 5.4, 0.6, "THB 54.32 of THB 1,500 (3.62%) from the checkouts that reported. Not an audited total.", size=14)
text(s, 0.6, 6.4, 5.4, 0.5, "Latency, not averaged: G2 Normal p95 550 ms · P5 crew game 1,068 ms (19 turns).", size=12, color=INK2)
steps = ["Set up 1 to 3 AIs with class and personality", "Load a prepared scene, two legal options", "AI chooses; What Jev chose panel, engine decides", "PvP challenge: accept, decline or forced", "Win, choose coins or evolution, new stats", "Memory from a kept or broken promise", "Flip the kill switch; backup badge shows", "Graphs: policy-only vs Jev, n, latency, spend"]
need_live = {2, 6}
text(s, 6.6, 1.95, 6, 0.4, "Spec §11 walk · 8 steps", size=18, font=DISPLAY, bold=True)
for i, t in enumerate(steps):
    col, r_ = divmod(i, 4)
    x, y = 6.6 + col * 3.15, 2.45 + r_ * 0.95
    live = i in need_live
    box(s, x, y, 3.0, 0.84, fill=PANEL, line=(ORANGE if live else LINE), lw=(3 if live else 2), r=0.14)
    pill(s, x + 0.12, y + 0.17, 0.5, str(i + 1), fill=INK, color="FFFFFF", h=0.5, size=14)
    text(s, x + 0.72, y, 2.2, 0.84, t, size=12, anchor="m")
box(s, 6.6, 6.4, 6.15, 0.55, fill=PANEL, line=ORANGE, lw=2, r=0.12)
text(s, 6.75, 6.4, 5.9, 0.55, "Offline keyless rehearsal only. Not verified: 1 human with 1, 2 and 3 AI seats under the kill switch. Steps 3 and 7 need live Jev.", size=11, anchor="m")

# ---- S11 -------------------------------------------------------------
s = base(11, "Human evidence, timeline and limitations", "What the people evidence does and does not show", source="PLAN.md · offline rehearsal (#325) · P5 results · limitations")
ms = [("October", "Project start", False), ("November", "Re-plan, stretch work cut", False), ("10 Dec", "Offline rehearsal, 8 of 8 steps", False), ("Open", "Live Jev rehearsal", True), ("15 Dec", "Submission", False)]
ln = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(1.2), Inches(2.52), Inches(10.9), Inches(0.06)); ln.fill.solid(); ln.fill.fore_color.rgb = rgb(LIP); ln.line.fill.background()
for i, (d, t, op) in enumerate(ms):
    x = 1.2 + i * 2.725
    c = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x - 0.16), Inches(2.4), Inches(0.32), Inches(0.32))
    c.fill.solid(); c.fill.fore_color.rgb = rgb(ORANGE if op else (RED if i == 4 else INK)); c.line.color.rgb = rgb("FFFFFF"); c.line.width = Pt(2)
    text(s, x - 1.2, 1.9, 2.4, 0.4, d, size=16, font=DISPLAY, bold=True, align="c")
    text(s, x - 1.2, 2.85, 2.4, 0.7, t, size=13, color=INK2, align="c")
cols = [("Early G1 sheets (3)", "Did not establish the hesitation and live-turn requirement.", LIP),
        ("P5 crew round", "Pinned build, no release blockers in tested paths. Tab-icon finding fixed.", GRASS),
        ("P5-F02", "Locked-Standard note. Standard is open now, but no participant run shows how the longer game plays.", ORANGE)]
for i, (h, d, c) in enumerate(cols):
    x = 0.6 + i * 4.15
    box(s, x, 3.85, 3.9, 2.0, lw=2)
    box(s, x, 3.85, 3.9, 0.2, fill=c, line=None, r=0.1)
    text(s, x + 0.25, 4.2, 3.4, 0.4, h, size=17, font=DISPLAY, bold=True)
    text(s, x + 0.25, 4.7, 3.4, 1.1, d, size=13, color=INK2)
text(s, 0.6, 6.15, 12.1, 0.7, "No consented coded P5 participant sheet is in this evidence snapshot. The duel covered two Greedy seats and no live Sell question: no general chat or memory effect is claimed.", size=14, bold=True)

# ---- S12 -------------------------------------------------------------
s = base(12, "What is done, what remains and what we learned", "Playable, replayable and honest about the gaps", source="Report conclusion · Spec §§8–9")
box(s, 0.6, 1.95, 3.95, 4.2, lw=2)
pill(s, 0.85, 2.15, 1.3, "Done", fill=GRASS, size=13)
text(s, 0.85, 2.75, 3.5, 3.9, ["Playable local game and watch mode", "Replay", "Keyless, reproducible evaluation", "Off switch for either AI service"], size=18)
box(s, 4.75, 1.95, 3.95, 4.2, lw=2)
pill(s, 5.0, 2.15, 1.8, "Remains", fill=ORANGE, color="FFFFFF", size=13)
text(s, 5.0, 2.75, 3.5, 3.9, ["Larger participant cohort", "Verified live adversarial speech recording", "Live Jev rehearsal", "Public hosting: out of scope"], size=18)
box(s, 8.9, 1.95, 3.85, 4.2, fill=INK, line=None)
text(s, 9.15, 2.15, 3.4, 0.4, "Four lessons", size=20, font=DISPLAY, bold=True, color=GOLD)
text(s, 9.15, 2.75, 3.4, 3.9, ["Keep legality in the engine.", "Register the decision rule before the result.", "Check what indirect outputs reveal.", "Keep paid calls out of the dev loop."], size=18, color="FFFFFF")

notes = notes_for()
for i, sl in enumerate(prs.slides, 1):
    sl.notes_slide.notes_text_frame.text = notes[i]
prs.core_properties.author = "Poke Monopoly team"
prs.core_properties.title = "Poke Monopoly: auditable AI rivals in a web board game"
prs.save(sys.argv[1])
