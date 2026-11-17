import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const LOGIN = process.env.GITHUB_USERNAME || 'sphereofrupayan';
const TOKEN = process.env.GITHUB_TOKEN;
const OUT_PATH = process.env.ACTIVITY_OUT || 'assets/github/activity.json';

if (!TOKEN) {
  throw new Error('GITHUB_TOKEN is required to export GitHub activity.');
}

const LEVEL_MAP = {
  NONE: 0,
  FIRST_QUARTILE: 1,
  SECOND_QUARTILE: 2,
  THIRD_QUARTILE: 3,
  FOURTH_QUARTILE: 4,
};

const QUERY = `
query ExportActivity($login: String!, $cursor: String) {
  user(login: $login) {
    login
    name
    avatarUrl
    url
    followers { totalCount }
    following { totalCount }
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
    repositories(
      ownerAffiliations: OWNER
      privacy: PUBLIC
      first: 100
      after: $cursor
      orderBy: { field: UPDATED_AT, direction: DESC }
    ) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes {
        name
        description
        url
        homepageUrl
        stargazerCount
        forkCount
        isFork
        isArchived
        pushedAt
        updatedAt
        primaryLanguage {
          name
          color
        }
      }
    }
  }
}
`;

async function graphql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
      'User-Agent': 'portfolio-github-activity-exporter',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!res.ok) {
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${await res.text()}`);
  }
  const payload = await res.json();
  if (payload.errors?.length) {
    throw new Error(payload.errors.map((e) => e.message).join('; '));
  }
  return payload.data;
}

async function main() {
  const allRepos = [];
  let cursor = null;
  let userSnapshot = null;

  do {
    const data = await graphql(QUERY, { login: LOGIN, cursor });
    const user = data?.user;
    if (!user) {
      throw new Error(`GitHub user "${LOGIN}" not found.`);
    }
    if (!userSnapshot) {
      userSnapshot = user;
    }
    allRepos.push(...(user.repositories?.nodes || []));
    const pageInfo = user.repositories?.pageInfo;
    cursor = pageInfo?.hasNextPage ? pageInfo.endCursor : null;
  } while (cursor);

  const nonForkRepos = allRepos.filter((repo) => !repo.isFork);
  const totalStars = nonForkRepos.reduce((sum, repo) => sum + (repo.stargazerCount || 0), 0);
  const totalForks = nonForkRepos.reduce((sum, repo) => sum + (repo.forkCount || 0), 0);

  const calendar = userSnapshot.contributionsCollection?.contributionCalendar;
  const days = (calendar?.weeks || []).flatMap((week) =>
    (week.contributionDays || []).map((day) => ({
      date: day.date,
      count: day.contributionCount,
      level: LEVEL_MAP[day.contributionLevel] ?? 0,
    }))
  );

  const output = {
    generatedAt: new Date().toISOString(),
    user: {
      login: userSnapshot.login,
      name: userSnapshot.name || userSnapshot.login,
      avatar_url: userSnapshot.avatarUrl,
      html_url: userSnapshot.url,
      followers: userSnapshot.followers?.totalCount ?? 0,
      following: userSnapshot.following?.totalCount ?? 0,
      public_repos: userSnapshot.repositories?.totalCount ?? allRepos.length,
      total_stars: totalStars,
      total_forks: totalForks,
    },
    contributions: {
      total: { lastYear: calendar?.totalContributions ?? days.reduce((s, d) => s + d.count, 0) },
      contributions: days,
    },
    repos: nonForkRepos.map((repo) => ({
      name: repo.name,
      description: repo.description,
      html_url: repo.url,
      homepage: repo.homepageUrl,
      stargazers_count: repo.stargazerCount,
      forks_count: repo.forkCount,
      language: repo.primaryLanguage?.name || null,
      language_color: repo.primaryLanguage?.color || null,
      fork: repo.isFork,
      archived: repo.isArchived,
      pushed_at: repo.pushedAt,
      updated_at: repo.updatedAt,
    })),
  };

  await mkdir(dirname(OUT_PATH), { recursive: true });
  await writeFile(OUT_PATH, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${OUT_PATH} (${output.repos.length} repos, ${days.length} contribution days)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
