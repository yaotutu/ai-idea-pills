/**
 * GitHub 项目分析工具
 * 从 GitHub URL 提取项目信息
 */

export interface GitHubRepo {
  owner: string;
  repo: string;
  url: string;
  stars?: number;
  forks?: number;
  description?: string;
  language?: string;
  topics?: string[];
  readme?: string;
}

/**
 * 从各种格式的输入中提取 GitHub 仓库信息
 */
export function parseGitHubUrl(input: string): { owner: string; repo: string } | null {
  // 支持格式：
  // - https://github.com/owner/repo
  // - github.com/owner/repo
  // - owner/repo

  const patterns = [
    /(?:https?:\/\/)?github\.com\/([^\/]+)\/([^\/\s?#]+)/i,
    /^([a-zA-Z0-9-]+)\/([a-zA-Z0-9-._]+)$/,
  ];

  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (match) {
      const owner = match[1];
      let repo = match[2];

      // 移除可能的 .git 后缀
      repo = repo.replace(/\.git$/, '');

      return { owner, repo };
    }
  }

  return null;
}

/**
 * 从 GitHub API 获取仓库信息
 */
export async function fetchGitHubRepoInfo(owner: string, repo: string): Promise<GitHubRepo | null> {
  try {
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}`;

    const response = await fetch(apiUrl, {
      headers: {
        Accept: 'application/vnd.github.v3+json',
        'User-Agent': 'AI-Idea-Pills',
      },
    });

    if (!response.ok) {
      console.error(`[GitHubAnalyzer] ✗ API 请求失败: ${response.status} ${response.statusText}`);
      return null;
    }

    const data = await response.json();

    return {
      owner,
      repo,
      url: `https://github.com/${owner}/${repo}`,
      stars: data.stargazers_count,
      forks: data.forks_count,
      description: data.description,
      language: data.language,
      topics: data.topics || [],
    };
  } catch (error: any) {
    console.error(`[GitHubAnalyzer] ✗ 获取仓库信息失败:`, error.message);
    return null;
  }
}

/**
 * 获取 README 内容
 */
export async function fetchGitHubReadme(owner: string, repo: string): Promise<string | null> {
  try {
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/readme`;

    const response = await fetch(apiUrl, {
      headers: {
        Accept: 'application/vnd.github.raw+json',
        'User-Agent': 'AI-Idea-Pills',
      },
    });

    if (!response.ok) {
      console.error(`[GitHubAnalyzer] ✗ README 请求失败: ${response.status} ${response.statusText}`);
      return null;
    }

    const readme = await response.text();

    // 截取前 2000 字符（避免太长）
    return readme.length > 2000 ? readme.substring(0, 2000) + '\n\n...(README 已截断)' : readme;
  } catch (error: any) {
    console.error(`[GitHubAnalyzer] ✗ 获取 README 失败:`, error.message);
    return null;
  }
}

/**
 * 完整分析 GitHub 仓库
 */
export async function analyzeGitHubRepo(input: string): Promise<GitHubRepo | null> {
  console.log(`[GitHubAnalyzer] 📊 分析 GitHub 仓库: ${input}`);

  // 1. 解析 URL
  const parsed = parseGitHubUrl(input);
  if (!parsed) {
    console.error(`[GitHubAnalyzer] ✗ 无法解析 GitHub URL: ${input}`);
    return null;
  }

  const { owner, repo } = parsed;
  console.log(`[GitHubAnalyzer]    仓库: ${owner}/${repo}`);

  // 2. 获取仓库信息
  const repoInfo = await fetchGitHubRepoInfo(owner, repo);
  if (!repoInfo) {
    return null;
  }

  // 3. 获取 README（可选）
  const readme = await fetchGitHubReadme(owner, repo);
  if (readme) {
    repoInfo.readme = readme;
  }

  console.log(`[GitHubAnalyzer] ✓ 分析完成`);
  console.log(`[GitHubAnalyzer]    Stars: ${repoInfo.stars}, Forks: ${repoInfo.forks}`);
  console.log(`[GitHubAnalyzer]    语言: ${repoInfo.language || '未知'}`);

  return repoInfo;
}
