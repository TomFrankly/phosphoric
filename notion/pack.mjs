/**
 * Makes `deploy/`: a Worker that stands on its own, with the page already built. Notion builds a Worker
 * from the files it's sent, and the app's own code is outside this folder.
 */
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(here, 'deploy')
const shell = process.platform === 'win32'
execFileSync('npm', ['run', 'notion:build'], { stdio: 'inherit', cwd: resolve(here, '..'), shell })

// `workers.json` (which Worker this is, written by the first deploy) stays.
for (const made of ['page', 'src', 'dist', 'package.json', 'package-lock.json']) rmSync(resolve(out, made), { recursive: true, force: true })
mkdirSync(resolve(out, 'src'), { recursive: true })
cpSync(resolve(here, 'block/dist'), resolve(out, 'page'), { recursive: true })

const project = /\tpath: '\.\/block',\n\tcommand: .*\n\toutput: .*\n/
const source = readFileSync(resolve(here, 'src/index.ts'), 'utf8')
if (!project.test(source)) throw new Error('src/index.ts no longer says where the block is the way pack.mjs expects')
writeFileSync(resolve(out, 'src/index.ts'), stripTypeScriptTypes(source).replace(project, "\ttype: 'static',\n\tpath: './page',\n"))

// Without its types index.ts is plain JavaScript, so building it is a copy: nothing else to install over there.
const { name, dependencies } = JSON.parse(readFileSync(resolve(here, 'package.json'), 'utf8'))
writeFileSync(resolve(out, 'package.json'), JSON.stringify({ name, private: true, version: '0.0.0', type: 'module', scripts: { build: 'mkdir -p dist && cp src/index.ts dist/index.js' }, dependencies }, null, '\t') + '\n')
execFileSync('npm', ['install', '--package-lock-only', '--ignore-scripts'], { stdio: 'inherit', cwd: out, shell })
