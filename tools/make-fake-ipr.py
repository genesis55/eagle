"""Write test/fake-individual-progress-report.pdf: a TroopMaster-style
Individual Progress Report with invented scouts, for testing troop mode.
Run: python3 tools/make-fake-ipr.py"""
import pathlib

SCOUTS = [
  dict(name="Testwood, Zephyrine", patrol="Hawks", rank="Life", rdate="03/15/25", dob="05/20/10", age="16", pos="Patrol Leader",
       joined="09/01/21", ranks=[("09/10/21","Scout"),("01/12/22","Tenderfoot"),("06/02/22","Second Class"),("11/20/22","First Class"),("09/05/23","Star"),("03/15/25","Life")],
       reqs=[("Camping*","04/10/25"),("Communication*","08/22/25"),("Eagle Project",None),("Board of Review",None)],
       needed=["Cooking","Family Life"], total=16,
       badges="Archery, Camping*, Citizenship In Community*, Citizenship In Nation*, Communication*, Emergency Preparedness*, First Aid*, Hiking*, Personal Fitness*, Personal Management*, Environmental Science*, Citizenship in Society#, Citizenship In World*, Chess, Fishing, Geology",
       partial=[("Cooking (2022) : 60%","02/01/25","10/30/25")]),
  dict(name="Sample, Jordan", patrol="Owls", rank="First Class", rdate="02/01/25", dob="11/02/12", age="14", pos="",
       joined="08/15/23", ranks=[("08/20/23","Scout"),("12/01/23","Tenderfoot"),("05/10/24","Second Class"),("02/01/25","First Class")],
       reqs=[("Swimming*","07/15/25"),("Position of Responsibility (120 days remaining)",None)],
       needed=[], total=3, badges="First Aid*, Swimming*, Art", partial=[]),
  dict(name="Example, Riley", patrol="Hawks", rank="", rdate="", dob="02/14/14", age="12", pos="",
       joined="10/01/25", ranks=[], reqs=[("1a. Prepare To Camp",None),("1b. Camp and Pitch Tent","11/08/25")], needed=[], total=0, badges="", partial=[]),
]

def scout_lines(s):
    L = ["12/18/2026", "Troop 99 Individual Progress",
         "Name:", s["name"], "Email:", "Patrol:", s["patrol"], "Phone:", "Rank:"] + ([s["rank"]] if s["rank"] else []) + \
        ["Date:"] + ([s["rdate"]] if s["rdate"] else []) + ["Date of Birth:", s["dob"], "Age:", s["age"], "Position:"] + \
        ([s["pos"]] if s["pos"] else []) + ["Date Joined Unit:", s["joined"], "BSA ID:", "Next Rank: Eagle", "Requirements Complete:", "Requirements Remaining:"]
    for r, d in s["reqs"]:
        L.append(r)
        if d: L.append(d)
    if s["needed"]:
        L.append("**Eagle required badges must come from the following list:")
        L += s["needed"]
    L += ["Advancement Summary", "Rank Advancements", f'{s["total"]} Merit Badges (*Eagle Required)']
    L += [f"{d}   {r}" for d, r in s["ranks"]]
    b = s["badges"]
    while b:  # wrap like the real report
        cut = b.rfind(", ", 0, 80) + 2 if len(b) > 80 else len(b)
        L.append(b[:cut].strip()); b = b[cut:]
    if s["partial"]:
        L.append("Partial Merit Badges")
        for head, st, last in s["partial"]:
            L += [head, "Start Date:", st, "Last Progress:", last, "Counselor:", "BSA ID:"]
    return L

def pdf(pages):
    objs = ["<< /Type /Catalog /Pages 2 0 R >>", None, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    kids = []
    for lines in pages:
        esc = lambda t: t.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        body = "BT /F1 9 Tf 40 760 Td 11 TL " + " ".join(f"({esc(t)}) Tj T*" for t in lines) + " ET"
        objs.append(f"<< /Length {len(body)} >>\nstream\n{body}\nendstream")
        objs.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {len(objs)} 0 R >>")
        kids.append(len(objs))
    objs[1] = f"<< /Type /Pages /Kids [{' '.join(f'{k} 0 R' for k in kids)}] /Count {len(kids)} >>"
    out, offs = "%PDF-1.4\n", []
    for i, o in enumerate(objs, 1):
        offs.append(len(out)); out += f"{i} 0 obj\n{o}\nendobj\n"
    x = len(out)
    out += f"xref\n0 {len(objs)+1}\n0000000000 65535 f \n" + "".join(f"{o:010d} 00000 n \n" for o in offs)
    out += f"trailer\n<< /Size {len(objs)+1} /Root 1 0 R >>\nstartxref\n{x}\n%%EOF\n"
    return out.encode("latin-1")

all_lines = [scout_lines(s) for s in SCOUTS]
first = all_lines[0]
pages = [first[:40], first[40:] + all_lines[1], all_lines[2]]  # scout 1 runs onto page 2
p = pathlib.Path(__file__).resolve().parent.parent / "test" / "fake-individual-progress-report.pdf"
p.write_bytes(pdf(pages)); print(p, p.stat().st_size, "bytes")
