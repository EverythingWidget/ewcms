export const REPO_VARS = [
  'GIT_DIR',
  'GIT_WORK_TREE',
  'GIT_INDEX_FILE',
  'GIT_OBJECT_DIRECTORY',
  'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  'GIT_COMMON_DIR',
  'GIT_PREFIX',
  'GIT_NAMESPACE',
  'GIT_QUARANTINE_PATH',
  'GIT_CEILING_DIRECTORIES',
  'GIT_DISCOVERY_ACROSS_FILESYSTEM',
  'GIT_CONFIG',
  'GIT_CONFIG_PARAMETERS',
  'GIT_CONFIG_COUNT',
  'GIT_REFLOG_ACTION',
];
const REPO_PATTERNS = [/^GIT_CONFIG_(KEY|VALUE)_\d+$/, /^GIT_PUSH_OPTION_/];

const isRepoVar = (k) => REPO_VARS.includes(k) || REPO_PATTERNS.some((re) => re.test(k));

export function repoEnv(env = process.env, extra = {}) {
  const out = {};
  for (const [k, v] of Object.entries(env)) if (!isRepoVar(k)) out[k] = v;
  return { ...out, ...extra };
}
