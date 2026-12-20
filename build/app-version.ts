import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

interface VersionParts {
  /** package.json's version, which `pnpm version` keeps equal to the latest `v*` tag. */
  version: string
  /** Short hash of the commit built, when git is available. */
  commit?: string
  /** Whether there were uncommitted changes. */
  dirty?: boolean
  /** Commits since the tag `v<version>`, when that tag is in the clone. */
  commitsSinceTag?: number
}

/**
 * `0.2.0` for a clean build of the release tag `v0.2.0`; otherwise the version plus build metadata:
 * `0.2.0+3.b88b2b9` three commits later, `-dirty` with uncommitted changes, and `0.2.0+b88b2b9`
 * when the tag is not in the clone.
 */
export function formatVersion({
  version,
  commit,
  dirty = false,
  commitsSinceTag,
}: VersionParts): string {
  if (commit === undefined) return version
  if (commitsSinceTag === 0 && !dirty) return version
  const build = commitsSinceTag === undefined ? commit : `${commitsSinceTag}.${commit}`
  return `${version}+${build}${dirty ? '-dirty' : ''}`
}

/** The app's version, read from package.json and git in the project folder. */
export function appVersion(): string {
  const root = new URL('..', import.meta.url)
  const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'))
  // Run git in this project's folder, whatever folder the build was started from
  const git = (command: string) =>
    execSync(`git ${command}`, { cwd: fileURLToPath(root), encoding: 'utf8', stdio: 'pipe' }).trim()

  let commit: string
  let dirty: boolean
  try {
    commit = git('rev-parse --short HEAD')
    dirty = git('status --porcelain') !== ''
  } catch {
    // No git where this is built
    return formatVersion({ version })
  }

  let commitsSinceTag: number | undefined
  try {
    commitsSinceTag = Number(git(`rev-list --count v${version}..HEAD`))
  } catch {
    // The release tag is not in this clone: Cloudflare's build clones without tags. The release
    // commit itself is still known by the message `pnpm release` gives it.
    if (git('log -1 --format=%s') === `Release ${version}`) commitsSinceTag = 0
  }

  return formatVersion({ version, commit, dirty, commitsSinceTag })
}
