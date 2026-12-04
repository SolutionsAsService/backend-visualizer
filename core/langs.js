// Language table: file extension -> tree-sitter grammar, and display names.
// A language with grammar:null is detected and counted but never parsed (no adapter yet).

export const EXT = {
  '.js': 'javascript', '.mjs': 'javascript', '.cjs': 'javascript', '.jsx': 'javascript',
  '.ts': 'typescript', '.mts': 'typescript', '.cts': 'typescript', '.tsx': 'tsx',
  '.vue': 'vue',
  '.py': 'python', '.pyi': 'python',
  '.go': 'go', '.rs': 'rust', '.java': 'java',
  '.c': 'c', '.h': 'c',
  '.cc': 'cpp', '.cpp': 'cpp', '.cxx': 'cpp', '.hpp': 'cpp', '.hh': 'cpp',
  '.cs': 'c_sharp', '.php': 'php', '.rb': 'ruby',
  '.css': 'css', '.html': 'html', '.htm': 'html',
  '.pl': 'perl', '.pm': 'perl', '.sql': 'sql',
};

// grammar file stem inside tree-sitter-wasms/out/ (null: no grammar available)
export const GRAMMAR = {
  javascript: 'javascript', typescript: 'typescript', tsx: 'tsx', vue: 'vue', python: 'python',
  go: 'go', rust: 'rust', java: 'java', c: 'c', cpp: 'cpp', c_sharp: 'c_sharp', php: 'php',
  ruby: 'ruby', css: 'css', html: 'html', perl: null, sql: null,
};

export const LANG_NAME = {
  javascript: 'JavaScript', typescript: 'TypeScript', tsx: 'TypeScript', vue: 'Vue', python: 'Python',
  go: 'Go', rust: 'Rust', java: 'Java', c: 'C', cpp: 'C++', c_sharp: 'C#', php: 'PHP', ruby: 'Ruby',
  css: 'CSS', html: 'HTML', perl: 'Perl', sql: 'SQL',
};

export const SKIP_DIRS = new Set([
  '.git', 'node_modules', '.hg', '.svn', 'dist', 'build', 'target', 'out', '.next', '.nuxt', '.venv', 'venv',
  '__pycache__', '.idea', '.vscode', 'vendor', 'coverage', '.cache', '.turbo', '.gradle', 'bower_components',
  '.pytest_cache', '.mypy_cache', '.tox', 'site-packages',
]);

export const LIMITS = { maxFiles: 4000, maxFileBytes: 400_000, maxTotalBytes: 80_000_000 };

export const MANIFESTS = new Set([
  'package.json', 'pyproject.toml', 'requirements.txt', 'go.mod', 'Cargo.toml', 'pom.xml', 'build.gradle',
  'composer.json', 'Gemfile', 'setup.py', 'Pipfile',
]);

export function extOf(path) {
  const i = path.lastIndexOf('.');
  const s = path.lastIndexOf('/');
  return i > s ? path.slice(i).toLowerCase() : '';
}

export function langOf(path) {
  return EXT[extOf(path)] || null;
}

export function isTestPath(p) {
  return /(^|\/)(tests?|__tests__|spec|specs)(\/|$)/i.test(p) || /(\.|_)(test|spec)\.[a-z]+$/i.test(p) || /(^|\/)test_[^/]+\.py$/.test(p) || /_test\.go$/.test(p);
}
