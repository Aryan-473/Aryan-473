import { readFile, writeFile, mkdir } from 'node:fs/promises';
const cfg = JSON.parse(await readFile(new URL('config.json', import.meta.url)));
const token = process.env.GITHUB_TOKEN;
if (!token) { console.log('No GITHUB_TOKEN set: skipping fetch.'); process.exit(0); }

const query = `query($login:String!,$after:String){ user(login:$login){
  followers{totalCount} pullRequests{totalCount} issues{totalCount}
  contributionsCollection{ totalCommitContributions
    contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount contributionLevel } } } }
  repositories(first:100,after:$after,ownerAffiliations:OWNER,privacy:PUBLIC){
    totalCount pageInfo{hasNextPage endCursor}
    nodes{ isFork stargazerCount languages(first:20){ edges{ size node{name} } } } } } }`;

let after = null, user, repos = [];
do {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'user-agent': 'profile-cards' },
    body: JSON.stringify({ query, variables: { login: cfg.username, after } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  user = json.data.user;
  repos.push(...user.repositories.nodes);
  after = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
} while (after);

const languages = {};
for (const r of repos.filter(r => !r.isFork))
  for (const e of r.languages.edges) languages[e.node.name] = (languages[e.node.name] ?? 0) + e.size;
const cal = user.contributionsCollection.contributionCalendar;
const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
await mkdir(new URL('data/', import.meta.url), { recursive: true });
await writeFile(new URL('data/github.json', import.meta.url), JSON.stringify({
  commits: user.contributionsCollection.totalCommitContributions,
  prs: user.pullRequests.totalCount, issues: user.issues.totalCount,
  stars: repos.reduce((s, r) => s + r.stargazerCount, 0),
  repos: user.repositories.totalCount, followers: user.followers.totalCount, languages,
  total: cal.totalContributions,
  days: cal.weeks.flatMap(w => w.contributionDays.map(d => ({ date: d.date, count: d.contributionCount, level: levels.indexOf(d.contributionLevel) }))),
}));
console.log('Saved profile/data/github.json');
