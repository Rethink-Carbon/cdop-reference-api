"""Reduce the four private December exports to a reviewable, offline comparison."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATE = "2026-12-21"


def select(row, *keys):
    return {key: row[key] for key in keys}


def capture(project_id):
    source = json.loads((HERE / "private" / (project_id + ".json")).read_text())
    assert source["exportedAt"].startswith(DATE + "T")
    (record,) = source["projects"]
    project = record["project"]
    assert project["projectId"] == project_id
    for key in ("locations", "validations", "verifications"):
        for row in record[key]:
            assert row["cadTrustProjectId"] == project["cadTrustProjectId"]
    events = {v["cadTrustVerificationId"]: v["verificationId"] for v in record["verifications"]}
    assert len(events) == len(set(events.values())) == len(record["verifications"])
    issues = []
    issue_ids = set()
    seen = set()
    for issue in record["issuances"]:
        assert issue["cadTrustIssuanceId"] not in issue_ids
        issue_ids.add(issue["cadTrustIssuanceId"])
        (location,) = record["locations"]
        assert issue["cadTrustLocationId"] == location["cadTrustLocationId"]
        counts = {"Held": 0, "Retired": 0, "Buffer": 0}
        units = issue["units"]
        assert units
        for unit in units:
            assert unit["cadTrustIssuanceId"] == issue["cadTrustIssuanceId"]
            assert unit["cadTrustUnitId"] not in seen
            seen.add(unit["cadTrustUnitId"])
            assert unit["unitMetric"] == "tCO2e"
            assert int(unit["unitEndBlock"]) - int(unit["unitStartBlock"]) + 1 == unit["unitCount"] > 0
            counts[unit["unitStatus"]] += unit["unitCount"]
        summary = {
            **select(issue, "issuanceId", "issuanceDate"),
            "verificationId": events[issue["cadTrustVerificationId"]],
            "rows": len(units),
            "quantities": counts,
        }
        # Only retain ranges already public in our registry sample. Never copy CATS serials.
        if project_id == "VCS1582" and issue["issuanceId"] == "VCS1582-15411":
            summary["blocks"] = compare_verra(units)
        issues.append(summary)
    return {
        "project": [select(project, "projectId", "projectName", "projectRegistryName",
                           "projectLink", "projectStatus", "projectStatusDate", "projectType",
                           "projectSector", "projectCreditingProgram")],
        "location": [select(x, "locationCountry", "locationRegion") for x in record["locations"]],
        "methodology": [select(x, "methodologyCode", "methodologyName", "methodologyVersion")
                        for x in record["methodologies"]],
        "validation": [select(x, "validationBody", "validationDate") for x in record["validations"]],
        "verification": [select(x, "verificationId", "verificationStartDate",
                                "verificationEndDate", "verificationBody")
                         for x in record["verifications"]],
        "issuance": issues,
    }


def compare_verra(units):
    registry = json.loads((HERE.parent / "0.4.0/verra-1582.json").read_text())
    public = {r["serial"]: r for r in registry["retirements"] + registry["activeHoldings"]}
    blocks = []
    for u in units:
        row = public.pop(u["unitSerialId"])
        assert u["unitCount"] == row["quantity"]
        assert row["serial"].split("-")[1:3] == [u["unitStartBlock"], u["unitEndBlock"]]
        if "date" in row:
            assert u["unitStatus"] == "Retired"
            assert u["unitStatusDate"] == row["date"]
            assert u["unitRetirementBeneficiary"] == row["beneficialOwner"]
            assert u["unitRetirementDetail"] == row["retirementReasonDetails"]
            assert u["unitStatusReason"] == row["retirementReason"]
        else:
            assert u["unitStatus"] == "Held"
        blocks.append(select(u, "unitSerialId", "unitCount", "unitStatus", "unitStatusDate"))
    assert not public
    return blocks


if __name__ == "__main__":
    data = {"exportedOn": DATE, "records": {
        key: capture(key) for key in ("ACI-00001", "VCS1582", "CDC-67", "P160339")
    }}
    print(json.dumps(data, indent=2, ensure_ascii=False))
