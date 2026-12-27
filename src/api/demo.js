// Public fixtures only. This marker is never sent to Supabase or the API.
export const demoPassword = "ExploreCosts!26";
export const demoSession = {
  access_token: "local-demo",
  user: {
    id: "demo",
    email: "demo@example.com",
    user_metadata: { full_name: "Demo Finance Analyst" },
  },
};
const company = {
  id: "regional-hiring",
  name: "Regional Recruitment Demo",
  home_currency: "USD",
  reporting_timezone: "Asia/Kuala_Lumpur",
};
const profile = {
  ...demoSession.user,
  isDemo: true,
  role: "finance",
  company,
  company_name: company.name,
  company_id: company.id,
};
const countries = [
  {
    id: "MY",
    name: "Malaysia",
    iso_code: "MY",
    default_reporting_currency: "MYR",
  },
  {
    id: "SG",
    name: "Singapore",
    iso_code: "SG",
    default_reporting_currency: "SGD",
  },
];
const consultants = [
  {
    id: "engineering",
    name: "Aisha Tan",
    job_title: "Engineering Recruiter",
    annual_salary: 18000,
    employment_start_date: "2025-01-01",
  },
  {
    id: "finance",
    name: "Daniel Lim",
    job_title: "Finance Recruiter",
    annual_salary: 36000,
    employment_start_date: "2025-04-01",
  },
].map((person, i) => ({
  ...person,
  salary_currency: "USD",
  salary_effective_from: person.employment_start_date,
  country_effective_from: person.employment_start_date,
  countries: countries[i],
  country_id: countries[i].id,
  email: person.id + ".recruiter@example.com",
  active: true,
  external_id: countries[i].id + "-RECRUITMENT",
}));

const expenses = [];
const placements = [];
const now = new Date();
for (const offset of [1, 2]) {
  const month = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1),
  )
    .toISOString()
    .slice(0, 7);
  for (const person of consultants) {
    const engineering = person.id === "engineering";
    const id = month + "-" + person.id;
    const date = month + "-24";
    placements.push({
      id,
      external_id: id,
      consultant_id: person.id,
      country_id: person.country_id,
      client: engineering
        ? "Kuala Lumpur Software Services"
        : "Singapore Accounting Services",
      placement_date: date,
      revenue_recognition_date: date,
      revenue_currency: "USD",
      revenue_amount: engineering ? 4800 : offset === 1 ? 3600 : 1800,
    });
    for (const [day, category, vendor, description, amount] of [
      [
        "16",
        "Travel",
        "Regional Rail",
        "On-site candidate interviews",
        engineering ? 200 : 300,
      ],
      [
        "08",
        "Software",
        "Recruitment Job Board",
        "Sponsored job listings",
        offset === 1 ? 400 : 600,
      ],
    ]) {
      const transaction_date = month + "-" + day;
      const rate = engineering ? 4.5 : 1.35;
      expenses.push({
        id: id + category,
        consultant_id: person.id,
        attributed_country_id: person.country_id,
        transaction_date,
        category,
        vendor,
        description: person.job_title + " - " + description,
        original_currency: "USD",
        original_amount: amount,
        expense_conversions: [
          {
            id: id + category,
            target_currency: person.countries.default_reporting_currency,
            applied_rate: rate,
            converted_amount: amount * rate,
            status: "finalized",
            requested_date: transaction_date,
            effective_rate_date: transaction_date,
            finalized_at: transaction_date + "T12:00:00Z",
          },
        ],
      });
    }
  }
}
expenses.sort((a, b) => b.transaction_date.localeCompare(a.transaction_date));
const conversions = expenses.flatMap((e) => e.expense_conversions);
const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);

function roi(query) {
  const groups = new Map();
  for (const placement of placements) {
    const person = consultants.find((p) => p.id === placement.consultant_id);
    const month = placement.placement_date.slice(0, 7);
    const year = month.slice(0, 4);
    const quarter = String(Math.ceil(Number(month.slice(5)) / 3));
    const filters = { month, year, quarter, consultant_id: person.id };
    if (
      Object.entries(filters).some(
        ([key, value]) => query.has(key) && query.get(key) !== value,
      )
    )
      continue;
    const period = { year, quarter: year + " Q" + quarter, month }[
      query.get("period")
    ];
    const key =
      period + (query.get("group_by") === "company" ? company.id : person.id);
    const row = groups.get(key) || {
      period,
      company: company.name,
      country: person.countries.name,
      country_id: person.country_id,
      consultant: person.name,
      consultant_id: person.id,
      placement_count: 0,
      operating_costs: 0,
      salary_costs: 0,
      revenue: 0,
    };
    const costs = expenses.filter(
      (e) =>
        e.consultant_id === person.id && e.transaction_date.startsWith(month),
    );
    row.operating_costs += sum(costs, "original_amount");
    // The demo has one placement per consultant in each full sample month.
    row.salary_costs += person.annual_salary / 12;
    row.costs = row.operating_costs + row.salary_costs;
    row.revenue += placement.revenue_amount;
    row.placement_count++;
    groups.set(key, row);
  }
  return {
    currency: "USD",
    salary_included: true,
    data: Array.from(groups.values(), (row) => ({
      ...row,
      profit: row.revenue - row.costs,
      roi_percent: (((row.revenue - row.costs) * 100) / row.costs).toFixed(2),
      cost_per_placement: row.costs / row.placement_count,
    })),
  };
}

export function demoRequest(path, method = "GET") {
  if (method !== "GET")
    throw new Error(
      "This demo is read-only. Sign in with your own account to make changes.",
    );
  const [route, search] = path.split("?");
  const query = new URLSearchParams(search);
  switch (route) {
    case "auth/profile":
      return { data: profile };
    case "conversions/exceptions":
      return { data: [] };
    case "reports/roi": {
      const report = roi(query);
      return {
        ...report,
        analysis_available: true,
        snapshot: JSON.stringify(
          report.data.map((r) => [
            r.period,
            r.costs,
            r.revenue,
            r.placement_count,
          ]),
        ),
      };
    }
    case "reports/consolidated":
      return {
        data: {
          currency: "USD",
          total: sum(expenses, "original_amount"),
          expense_count: expenses.length,
          unconverted_count: 0,
        },
      };
    case "reports/reconciliation":
      return {
        data: conversions,
        summary: {
          conversion_count: conversions.length,
          finalized_count: conversions.length,
          exception_count: 0,
        },
      };
    case "reports/country-costs":
      return {
        data: countries.map((country) => {
          const currency = country.default_reporting_currency;
          const rows = conversions.filter(
            (c) => c.target_currency === currency,
          );
          return {
            country_id: country.id,
            country: country.name,
            currency,
            total: sum(rows, "converted_amount"),
            expense_count: rows.length,
            unconverted_count: 0,
          };
        }),
      };
  }
  const lists = {
    countries,
    consultants,
    placements,
    expenses: expenses.filter(
      (e) =>
        e.transaction_date >= (query.get("from") || "") &&
        e.transaction_date <= (query.get("to") || "9999-12-31"),
    ),
    "audit-log": expenses.map((e) => ({
      id: e.id,
      actor_email: profile.email,
      operation: "INSERT",
      table_name: "expenses",
      record_id: e.id,
      occurred_at: e.transaction_date + "T10:00:00Z",
      after_data: e,
    })),
  };
  if (!Object.hasOwn(lists, route))
    throw new Error("Unavailable in the read-only demo.");
  const limit = Number(query.get("limit") || 50);
  const offset = Number(query.get("offset") || 0);
  const rows = lists[route];
  return {
    data: rows.slice(offset, offset + limit),
    pagination: { limit, offset, total: rows.length },
  };
}
