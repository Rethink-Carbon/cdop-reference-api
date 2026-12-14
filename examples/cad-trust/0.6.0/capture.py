"""Read public observer rows for the frozen set of registry IDs, without writing to CAD Trust."""
import argparse
import json
from datetime import date
from functools import lru_cache
from pathlib import Path
from urllib.request import urlopen

BASE = "https://observer.climateactiondata.org/api/v2/"
IDS = {
    "baudo": "3fb2abb2-3ebf-4552-8416-4325687eb2df",
    "bangkok": "973fb910-adea-4a1f-b75f-04c03874489d",
    "colorados": "992c7a4c-d79a-403a-8770-f075a7352ff6",
    "colorados-cdm": "0fd16623-cdd8-4515-bea2-effdf3cdf85b",
    "sahbio": "aa8f3dad-9f81-4ca2-b240-8af520de7d2a",
    "cooking": "68a3b19d-75c4-4b1d-9a98-69d3576b0ddf",
    "kima": "03601073-f308-44d0-8978-2c8f13af4bd0",
    "rice": "62b12da3-2532-49e2-8aab-c827d43e1334",
    "sihwa": "4937e7f1-f2eb-41f3-89b5-e4569ae8bf86",
    "lindero": "f4b3252e-4997-403a-922e-8bcfb93502f2",
    "pet": "fc03b113-43fe-440b-9ab2-25531d384704",
    "icraft": "5ef55fb4-f38f-4ad4-8c80-48ea62891fa2",
}


def collect(fetch, when):
    @lru_cache(None)
    def pages(tab, query):
        def page(i):
            return fetch(f"{tab}?page={i}&limit=1000&{query}")
        first = page(1)
        rows = first["data"][:]
        for i in range(2, first["pageCount"] + 1):
            response = page(i)
            if response["pageCount"] != first["pageCount"] or response["page"] != i:
                raise ValueError(f"Results changed for {tab}, repeat the read")
            rows.extend(response["data"])
        if rows:
            pk = next(iter(rows[0]))
            if not pk.startswith("cadTrust") or len(rows) != len({r[pk] for r in rows}):
                raise ValueError(f"Check paging and primary key for {tab}")
        return rows

    data = {}
    for key, uid in IDS.items():
        p = fetch("project/" + uid)
        assert p["cadTrustProjectId"] == uid
        org = p["orgUid"]

        def owned(tab):
            return pages(tab, "orgUid=" + org)

        def linked(tab):
            return [r for r in owned(tab) if r.get("cadTrustProjectId") == uid]

        r = data[key] = {"project": p}
        for tab in ["location", "estimation", "co-benefit", "rating", "stakeholder-projects"]:
            r[tab] = linked(tab)
        r["stakeholder"] = [fetch("stakeholder/" + x["cadTrustStakeholderId"])
                            for x in r["stakeholder-projects"]]
        r["project-methodology"] = pages("project-methodology", "cadTrustProjectId=" + uid)
        mids = {x["cadTrustMethodologyId"] for x in r["project-methodology"]}
        r["methodology"] = [m for m in owned("methodology") if m["cadTrustMethodologyId"] in mids]
        for tab in ["validation", "verification"]:
            r[tab] = [fetch(tab + "/" + i) for i in p["cadTrust" + tab.title() + "Ids"]]
            assert all(x["cadTrustProjectId"] == uid for x in r[tab])
        r["issuance"] = [i for i in owned("issuance") if i.get("cadTrustProjectId") == uid
                         or i.get("cadTrustVerificationId") in p["cadTrustVerificationIds"]]
        issuances = {x["cadTrustIssuanceId"] for x in r["issuance"]}
        r["unit"] = [dict(u) for u in owned("unit") if u.get("cadTrustProjectId") == uid
                     or u["cadTrustIssuanceId"] in issuances]
        for u in r["unit"]:
            assert u.get("cadTrustProjectId") in (None, uid) and u["cadTrustIssuanceId"] in issuances
            u.pop("unitCurrentOwner", None)
        units = {x["cadTrustUnitId"] for x in r["unit"]}
        r["unit-label"] = [x for x in owned("unit-label") if x["cadTrustUnitId"] in units]
        r["label"] = [fetch("label/" + i) for i in sorted({l["cadTrustLabelId"] for l in r["unit-label"]})]
        for tab, entries in r.items():
            if tab == "project":
                continue
            for row in entries:
                row.pop("createdByOrgUid", None)
                row.pop("orgUid", None)
                row.pop("createdAt", None)
                row.pop("updatedAt", None)
        # Minimise reproduction of narrative text. Retain explicit developer labels.
        desc = p.get("projectDescription")
        if desc and not desc.startswith("Project Developer:") and desc != "No Description":
            p["projectDescription"] = desc[:115] + ("…" if len(desc) > 115 else "")
    return {"date": when, "base": BASE, "records": data}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()

    def fetch(path):
        with urlopen(BASE + path, timeout=90) as response:
            return json.load(response)
    snapshot = collect(fetch, date.today().isoformat())
    with args.output.open("x", encoding="utf-8") as f:
        json.dump(snapshot, f, indent=2, ensure_ascii=False)
