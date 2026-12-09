"""Browser smoke test against a running planner. Requires Python Playwright and Chromium."""
import os
import shutil
import unittest
from playwright.sync_api import sync_playwright, expect


class PlannerTest(unittest.TestCase):
    def test_event_form(self):
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
            page = browser.new_page()
            page.route("**/api/plan", lambda route: route.fulfill(json={
                "tasks": [{"title": "Book venue", "detail": "Confirm capacity."}],
                "assumptions": ["Indoor reception"],
            }))
            page.route("**/api/workhorse", lambda route: route.fulfill(
                status=502, json={"error": "Workhorse could not produce a valid draft."}
            ))
            page.goto(os.getenv("PLANNER_URL", "http://localhost:3000"))
            submit = page.get_by_role("button", name="Create summary")
            summary = page.get_by_role("status")
            submit.click()
            self.assertEqual(page.locator("form :invalid").count(), 4)
            page.get_by_label("Event type").select_option("Wedding")
            page.get_by_label("Event date").fill("2028-04-15")
            budget = page.get_by_label("Budget")
            guests = page.get_by_label("Guest count")
            for amount, count in [("-5", "1"), ("0", "1"), ("1.005", "1"), ("5", "0"), ("5", "1.5")]:
                budget.fill(amount)
                guests.fill(count)
                submit.click()
                expect(summary).to_be_empty()
                self.assertGreater(page.locator("form :invalid").count(), 0)
            budget.fill("125000.50")
            guests.fill("75")
            submit.click()
            expect(summary).to_contain_text("Wedding on 15 April 2028 for 75 guests")
            expect(summary).to_contain_text("₹1,25,000.5")
            expect(summary).to_contain_text("Workhorse could not produce a valid draft.")
            expect(summary).to_contain_text("Book venue")
            expect(summary).to_contain_text("Indoor reception")
            guests.fill("1")
            expect(summary).to_be_empty()
            submit.click()
            expect(summary).to_contain_text("1 guest,")
            browser.close()


if __name__ == "__main__":
    unittest.main()
