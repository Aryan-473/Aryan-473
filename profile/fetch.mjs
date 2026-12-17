import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

if (!token) {
  console.log("[fetch] GITHUB_TOKEN not set — skipping GitHub fetch.");
  console.log(
    "[fetch] render.mjs will fall back to clearly labelled sample data.",
  );
  process.exit(0);
}

const query = `query {
  viewer {
    login name
    followers { totalCount }
    repositories(first: 100, ownerAffiliations: [OWNER]) {
      totalCount
      nodes {
        stargazerCount
        languages(first: 8, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name } } }
      }
    }
    contributionsCollection {
      totalCommitContributions totalPullRequestContributions totalIssueContributions
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } }
    }
  }
}`;

const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: {
    authorization: `bearer ${token}`,
    "content-type": "application/json",
    "user-agent": "profile-cards",
  },
  body: JSON.stringify({ query }),
});
if (!res.ok) {
  console.error(`[fetch] GraphQL HTTP ${res.status}: ${await res.text()}`);
  process.exit(1);
}
const json = await res.json();
if (json.errors) {
  console.error("[fetch]", JSON.stringify(json.errors));
  process.exit(1);
}

const v = json.data.viewer;
const days = v.contributionsCollection.contributionCalendar.weeks.flatMap((w) =>
  w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })),
);
days.sort((a, b) => a.date.localeCompare(b.date));

const stars = v.repositories.nodes.reduce((n, r) => n + r.stargazerCount, 0);
const languages = {};
for (const repo of v.repositories.nodes)
  for (const e of repo.languages?.edges ?? [])
    languages[e.node.name] = (languages[e.node.name] || 0) + e.size;

function streaks(days) {
  const byDate = new Map(days.map((d) => [d.date, d.count]));
  let longest = { length: 0, start: null, end: null },
    run = 0,
    runStart = null;
  for (const d of days) {
    if (d.count > 0) {
      if (run === 0) runStart = d.date;
      run++;
      if (run > longest.length)
        longest = { length: run, start: runStart, end: d.date };
    } else run = 0;
  }
  let cur = 0,
    i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--; // today may not be logged yet
  const end = i >= 0 ? days[i].date : null;
  while (i >= 0 && days[i].count > 0) {
    cur++;
    i--;
  }
  return {
    current: { length: cur, start: cur ? days[i + 1].date : null, end },
    longest,
  };
}

const out = {
  fetchedAt: new Date().toISOString(),
  login: v.login,
  commits: v.contributionsCollection.totalCommitContributions,
  prs: v.contributionsCollection.totalPullRequestContributions,
  issues: v.contributionsCollection.totalIssueContributions,
  stars,
  repos: v.repositories.totalCount,
  followers: v.followers.totalCount,
  totalContributions:
    v.contributionsCollection.contributionCalendar.totalContributions,
  ...streaks(days),
  calendar: days,
  languages,
};

mkdirSync(path.join(HERE, "data"), { recursive: true });
writeFileSync(
  path.join(HERE, "data", "github.json"),
  JSON.stringify(out, null, 2),
);
console.log(
  `[fetch] saved profile/data/github.json — ${out.totalContributions} contributions, ${out.current.length}d current streak.`,
);
