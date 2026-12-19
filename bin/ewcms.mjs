#!/usr/bin/env bun
/**
 * ewcms: the site's commands (src/cli/cli.mjs). Run in the site's folder (the site's package.json scripts do):
 *
 *   ewcms dev [--port N] [--host] [--no-images]   (in an empty folder: a new site first)
 *   ewcms build [--no-images]
 *   ewcms preview [--port N]
 *   ewcms check [--links] [--no-lint]
 *   ewcms images
 *   ewcms publish-media
 *
 * --root <dir> runs it for another site's folder. In a workspace with ewcms checked out, the
 * workspace's ewcms runs (src/cli/locate.mjs), whichever copy bun install put in the site's node_modules.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { preferredEngine } from '../src/cli/locate.mjs';

// Started by Node (a `node …/ewcms` call, or a script runner that picks Node): ewcms needs Bun, so
// run this same file with bun, the same arguments, stdio and exit code. Before anything loads the
// 'bun' module (src/cli/resolve-plugin.mjs).
if (typeof Bun === 'undefined') {
  const { spawn } = await import('node:child_process');
  // its own process group, so a stop reaches bun even when `bun` on PATH is a wrapper script
  // that starts the real binary as its child (pnpm's bun package does)
  const grouped = process.platform !== 'win32';
  const child = spawn('bun', [fileURLToPath(import.meta.url), ...process.argv.slice(2)], {
    stdio: 'inherit',
    detached: grouped,
  });
  // stopping this process (kill <pid>, Ctrl+C) stops bun too
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.on(sig, () => {
      try {
        if (grouped && child.pid) process.kill(-child.pid, sig);
        else child.kill(sig);
      } catch {
        // already gone
      }
    });
  const code = await new Promise((resolve) => {
    child.on('error', (err) => {
      if (err.code === 'ENOENT')
        console.error(
          'ewcms needs Bun 1.4 or newer, and bun is not on PATH: install it from https://bun.sh',
        );
      else console.error(`ewcms: could not start bun: ${err.message}`);
      resolve(1);
    });
    child.on('exit', (c, signal) => resolve(signal ? 1 : (c ?? 1)));
  });
  process.exit(code);
}

// This copy of ewcms, or the workspace's (src/cli/locate.mjs): hand over before loading anything
const self = fs.realpathSync(fileURLToPath(new URL('..', import.meta.url)));
const rootArg = process.argv.indexOf('--root');
const siteDir = path.resolve(rootArg > 0 ? process.argv[rootArg + 1] : process.cwd());
let engine = self;
try {
  engine = preferredEngine(siteDir) || self;
} catch (err) {
  console.error(`ewcms: ${err.message}`);
  process.exit(1);
}
// (that one's own check finds itself: no loop)
if (engine !== self) {
  if (process.env.EWCMS_VERBOSE) console.log(`ewcms: ${self} hands over to ${engine}`);
  await import(pathToFileURL(path.join(engine, 'bin', 'ewcms.mjs')).href);
} else await main();

async function main() {
  // ASCII output where Unicode would arrive garbled (Windows, piped: src/cli/term.mjs)
  const term = await import('../src/cli/term.mjs');
  if (term.wantsAscii()) term.asciiOutput();
  // the site's own files that import ewcms/… get this engine's (src/cli/resolve-plugin.mjs)
  (await import('../src/cli/resolve-plugin.mjs')).useEngine(self);
  const cli = await import('../src/cli/cli.mjs');
  const { ENGINE_VERSION } = await import('../src/cli/engine.mjs');

  const [command, ...rest] = process.argv.slice(2);
  const opts = { images: true, lint: true, links: false };
  const args = [];
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === '--port') {
      const v = rest[++i];
      opts.port = v === 'auto' ? 'auto' : Number(v); // auto: a free port from 5300 (#95)
    }
    else if (a === '--root') opts.root = rest[++i];
    else if (a === '--host') opts.host = true;
    else if (a === '--no-images') opts.images = false;
    else if (a === '--no-lint') opts.lint = false;
    else if (a === '--links') opts.links = true;
    else if (a === '--yes' || a === '-y') opts.yes = true;
    else if (a === '--preview') opts.preview = true;
    else args.push(a);
  }
  const root = path.resolve(opts.root || process.cwd());

  // `<command> --help` / `-h`: that command's help, and nothing runs or is written
  const COMMAND_HELP = {
    dev: 'usage: ewcms dev [--port N] [--host] [--no-images] [--yes]   (outside a site: asks before creating one; --yes skips the question)',
    build: 'usage: ewcms build [--no-images] [--preview]   (--preview, EWCMS_PREVIEW=1 or a Cloudflare Pages branch other than main: noindex, no trackers, no canonicals)',
    preview: 'usage: ewcms preview [--port N]',
    check: 'usage: ewcms check [--links] [--no-lint]',
    images: 'usage: ewcms images',
    'publish-media': 'usage: ewcms publish-media',
  };
  const COMMANDS = Object.keys(COMMAND_HELP);
  if (COMMANDS.includes(command) && rest.some((a) => a === '--help' || a === '-h')) {
    const lines = COMMAND_HELP[command];
    console.log(`ewcms ${ENGINE_VERSION}\n${lines}\n\n--root <dir> runs it for another site's folder.`);
    return;
  }

  const USAGE = `ewcms ${ENGINE_VERSION}
usage: ewcms <dev | build | preview | check | images | publish-media> [options]`;

  try {
    switch (command) {
      case 'dev':
        await cli.dev(root, opts);
        break;
      case 'build':
        await cli.build(root, opts);
        break;
      case 'preview':
        await cli.preview(root, opts);
        break;
      case 'check':
        if (!(await cli.check(root, opts))) process.exitCode = 1;
        break;
      case 'images': {
        const { buildImages } = await import('../src/cli/images.mjs');
        await buildImages(root);
        break;
      }
      case 'publish-media':
        await cli.publishMedia(root);
        break;
      case '--version':
      case '-v':
        console.log(ENGINE_VERSION);
        break;
      default:
        console.log(USAGE);
        if (command && command !== 'help' && command !== '--help') process.exitCode = 1;
    }
  } catch (err) {
    console.error(`ewcms ${command}: ${err.message}`);
    process.exitCode = 1;
  }
}
