"""End-to-end API & workflow tests for WardLine."""

from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

from app.db import init_db, transaction
from app.main import app
from app.seed import DEMO_PASSWORD, seed_demo_data


class WardLineE2ETest(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_dir = tempfile.TemporaryDirectory()
        self.db_path = str(Path(self.tmp_dir.name) / "test_wardline.db")
        os.environ["WARDLINE_DB_PATH"] = self.db_path
        init_db(self.db_path)
        with transaction(self.db_path) as conn:
            seed_demo_data(conn, force_reset=True)
        self.client = TestClient(app)

    def tearDown(self) -> None:
        self.tmp_dir.cleanup()

    def _login(self, username: str) -> dict[str, str]:
        resp = self.client.post("/api/auth/login", json={"username": username, "password": DEMO_PASSWORD})
        self.assertEqual(resp.status_code, 200, resp.text)
        return {"Authorization": f"Bearer {resp.json()['access_token']}"}

    def test_auth_and_rbac_enforcement(self) -> None:
        # Unauthenticated rejected
        self.assertEqual(self.client.get("/api/episodes").status_code, 401)
        # Billing staff cannot initiate medical discharge
        bill_hdrs = self._login("billing1")
        admissions = self.client.get("/api/admissions", headers=bill_hdrs)
        self.assertEqual(admissions.status_code, 403)
        resp = self.client.post("/api/episodes", json={"admission_id": 7}, headers=bill_hdrs)
        self.assertEqual(resp.status_code, 403)

    def test_full_discharge_lifecycle_and_validation(self) -> None:
        doc_hdrs = self._login("doctor1")
        coord_hdrs = self._login("coord1")
        bill_hdrs = self._login("billing1")
        pharm_hdrs = self._login("pharmacy1")
        nurse_hdrs = self._login("nursing1")
        trans_hdrs = self._login("transport1")

        # 1. Pick an ADMITTED synthetic admission
        adms = self.client.get("/api/admissions", headers=doc_hdrs).json()["admissions"]
        open_adm = next(a for a in adms if a["status"] == "ADMITTED")

        # 2. Doctor initiates discharge -> creates episode + 5 tasks once
        create_resp = self.client.post(
            "/api/episodes",
            json={"admission_id": open_adm["id"], "operational_priority": "EXPEDITED", "clinical_note": "Clinically fit"},
            headers=doc_hdrs,
        )
        self.assertEqual(create_resp.status_code, 201, create_resp.text)
        ep = create_resp.json()["episode"]
        self.assertEqual(len(ep["tasks"]), 5)

        # Duplicate discharge request for same admission rejected with 409
        dup_resp = self.client.post("/api/episodes", json={"admission_id": open_adm["id"]}, headers=doc_hdrs)
        self.assertEqual(dup_resp.status_code, 409)

        # 3. Department isolation: pharmacy cannot start billing task
        billing_task = next(t for t in ep["tasks"] if t["department_code"] == "BILLING")
        bad_dept = self.client.post(f"/api/tasks/{billing_task['id']}/action", json={"action": "start"}, headers=pharm_hdrs)
        self.assertEqual(bad_dept.status_code, 403)

        # 4. Final verification cannot start before parallel clearances complete
        final_task = next(t for t in ep["tasks"] if t["task_type"] == "FINAL_VERIFICATION")
        premature_final = self.client.post(f"/api/tasks/{final_task['id']}/action", json={"action": "start"}, headers=coord_hdrs)
        self.assertEqual(premature_final.status_code, 409)

        # 5. Pharmacy starts, blocks without reason (400), blocks with reason (200), then resumes & completes
        pharm_task = next(t for t in ep["tasks"] if t["department_code"] == "PHARMACY")
        self.assertEqual(self.client.post(f"/api/tasks/{pharm_task['id']}/action", json={"action": "start"}, headers=pharm_hdrs).status_code, 200)
        self.assertEqual(self.client.post(f"/api/tasks/{pharm_task['id']}/action", json={"action": "block", "note": ""}, headers=pharm_hdrs).status_code, 400)

        blk_resp = self.client.post(
            f"/api/tasks/{pharm_task['id']}/action",
            json={"action": "block", "note": "Waiting ward med return"},
            headers=pharm_hdrs,
        )
        self.assertEqual(blk_resp.status_code, 200)
        self.assertEqual(blk_resp.json()["episode"]["status"], "BLOCKED")

        # Blocker alert generated
        alerts = self.client.get("/api/alerts", headers=coord_hdrs).json()["alerts"]
        self.assertTrue(any(a["event_type"] == "task_blocked" and a["episode_id"] == ep["id"] for a in alerts))

        # Resume & complete pharmacy
        self.assertEqual(
            self.client.post(f"/api/tasks/{pharm_task['id']}/action", json={"action": "resume", "note": "Vials reconciled"}, headers=pharm_hdrs).status_code,
            200,
        )
        self.assertEqual(
            self.client.post(f"/api/tasks/{pharm_task['id']}/action", json={"action": "complete", "note": "Cleared"}, headers=pharm_hdrs).status_code,
            200,
        )

        # 6. Premature departure rejected while other tasks remain
        early_dep = self.client.post(f"/api/episodes/{ep['id']}/depart", json={"departure_note": "Trying early"}, headers=coord_hdrs)
        self.assertEqual(early_dep.status_code, 400)

        # 7. Complete remaining parallel tasks concurrently
        for hdrs, dept_code in [(bill_hdrs, "BILLING"), (nurse_hdrs, "NURSING"), (trans_hdrs, "TRANSPORT")]:
            t = next(x for x in ep["tasks"] if x["department_code"] == dept_code)
            self.assertEqual(self.client.post(f"/api/tasks/{t['id']}/action", json={"action": "start"}, headers=hdrs).status_code, 200)
            self.assertEqual(self.client.post(f"/api/tasks/{t['id']}/action", json={"action": "complete", "note": "Done"}, headers=hdrs).status_code, 200)

        # 8. Coordinator completes final verification -> READY_TO_LEAVE
        self.assertEqual(self.client.post(f"/api/tasks/{final_task['id']}/action", json={"action": "start"}, headers=coord_hdrs).status_code, 200)
        fin_comp = self.client.post(f"/api/tasks/{final_task['id']}/action", json={"action": "complete", "note": "Packet verified"}, headers=coord_hdrs)
        self.assertEqual(fin_comp.status_code, 200)
        self.assertEqual(fin_comp.json()["episode"]["status"], "READY_TO_LEAVE")

        # 9. Non-coordinator cannot record departure
        self.assertEqual(self.client.post(f"/api/episodes/{ep['id']}/depart", json={}, headers=bill_hdrs).status_code, 403)

        # 10. Coordinator records physical departure -> DEPARTED & audit trail verified
        dep_ok = self.client.post(f"/api/episodes/{ep['id']}/depart", json={"departure_note": "Left ward via gate 2"}, headers=coord_hdrs)
        self.assertEqual(dep_ok.status_code, 200)
        dep_ep = dep_ok.json()["episode"]
        self.assertEqual(dep_ep["status"], "DEPARTED")
        self.assertIsNotNone(dep_ep["departed_at"])
        self.assertTrue(any(a["action"] == "DISCHARGE_DEPARTED" for a in dep_ep["audit_logs"]))

        # Repeated departure rejected
        self.assertEqual(self.client.post(f"/api/episodes/{ep['id']}/depart", json={}, headers=coord_hdrs).status_code, 409)

    def test_optimistic_concurrency_and_analytics(self) -> None:
        coord_hdrs = self._login("coord1")
        bill_hdrs = self._login("billing1")
        tasks = self.client.get("/api/tasks", headers=bill_hdrs).json()["tasks"]
        pending_t = next(t for t in tasks if t["status"] == "PENDING")

        # First start succeeds with expected_version
        ok = self.client.post(
            f"/api/tasks/{pending_t['id']}/action",
            json={"action": "start", "expected_version": pending_t["version"]},
            headers=bill_hdrs,
        )
        self.assertEqual(ok.status_code, 200)

        # Stale version rejected with 409
        stale = self.client.post(
            f"/api/tasks/{pending_t['id']}/action",
            json={"action": "complete", "expected_version": pending_t["version"]},
            headers=bill_hdrs,
        )
        self.assertEqual(stale.status_code, 409)

        # Analytics returns real seeded metrics + sequential vs parallel comparison
        analytics = self.client.get("/api/analytics", headers=coord_hdrs)
        self.assertEqual(analytics.status_code, 200)
        data = analytics.json()
        self.assertGreaterEqual(data["summary"]["completed_episodes"], 2)
        self.assertGreater(data["process_comparison"]["sequential_minutes"], data["process_comparison"]["parallel_minutes"])


if __name__ == "__main__":
    unittest.main()
