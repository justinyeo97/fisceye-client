import { expect, it, vi } from "vitest";
import { apiRequest } from "./client.js";
import { demoSession } from "./demo.js";

const token = demoSession.access_token;
const read = (path) => apiRequest(path, { token });

it("never sends demo data or mutations to production", async () => {
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("unexpected fetch"));
  try {
    expect((await read("auth/profile")).data.id).toBe(demoSession.user.id);
    await expect(
      apiRequest("expenses", { token, method: "POST" }),
    ).rejects.toThrow("read-only");
    await expect(read("unknown")).rejects.toThrow("Unavailable");
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    fetch.mockRestore();
  }
});

it("reconciles the demo ledger with ROI, filters and pagination", async () => {
  const { data } = await read("reports/roi?group_by=country&period=month");
  expect(data).toHaveLength(4);
  const spend = (await read("reports/consolidated")).data;
  expect(spend.total).toBe(3000);
  expect(data.reduce((s, r) => s + r.operating_costs, 0)).toBe(spend.total);
  expect(data.reduce((s, r) => s + r.salary_costs, 0)).toBe(9000);
  const page = await read("expenses?limit=2&offset=7");
  expect(page.data).toHaveLength(1);
  expect(page.pagination.total).toBe(8);
  const month = data[0].period;
  const filtered = await read(
    "reports/roi?period=month&group_by=company&month=" + month,
  );
  expect(filtered.data[0].placement_count).toBe(2);
  expect(filtered.data[0].profit).toBe(2600);
});

it("covers both sample months with each consultant's base salary", async () => {
  const { data: people } = await read("consultants");
  const report = await read("reports/roi?group_by=consultant&period=month");
  expect(report.salary_included).toBe(true);
  for (const person of people) {
    expect(person.salary_currency).toBe("USD");
    expect(person.annual_salary).toBeGreaterThan(0);
    const rows = report.data.filter((r) => r.consultant_id === person.id);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(person.salary_effective_from <= row.period + "-01").toBe(true);
      expect(row.salary_costs).toBe(person.annual_salary / 12);
      expect(row.costs).toBe(row.operating_costs + row.salary_costs);
    }
  }
});
