'use strict';

/**
 * 从 vendor 脚本自动生成能力清单（CAPABILITIES.md）。
 * 只陈述代码里能看到的事实：创建的全局对象、日志标签、大小、依赖的宿主契约。
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../src/injected/vendor');
const OUT = path.join(__dirname, '../CAPABILITIES.md');

function describe(code) {
  const globals = [...new Set([...code.matchAll(/window\.(__?[A-Za-z0-9_]+)\s*=/g)].map((m) => m[1]))];
  const labels = [...new Set([...code.matchAll(/['"`]([^'"`\n]{2,18}(?:->|：|:)[^'"`\n]{0,18})['"`]/g)].map((m) => m[1]))];
  const deps = [];
  if (/__zkPddPositionQueue|q\.next\(/.test(code)) deps.push('队列 q.next()');
  if (/__pigeonWebpackRequire/.test(code)) deps.push('pigeon webpack');
  if (/csBridge/.test(code)) deps.push('csBridge');
  if (/MutationObserver/.test(code)) deps.push('MutationObserver');
  if (/WebSocket/.test(code)) deps.push('WebSocket');
  if (/XMLHttpRequest/.test(code)) deps.push('XHR');
  if (/\/latitude\/|\/mercury\/|\/plateau\//.test(code)) deps.push('拼多多内部接口');
  if (/imsdk|intelligentservice/.test(code)) deps.push('千牛 imsdk');
  return { globals: globals.slice(0, 5), labels: labels.slice(0, 3), deps };
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const lines = ['# 能力清单（由 scripts/capabilities.js 生成）', '',
    '> 每个条目对应 vendor 里的一段脚本。`全局` 是它挂在 window 上的入口，`标签` 是它打印的日志，`依赖` 是它需要宿主提供的契约。', ''];

  let total = 0;
  for (const [group, entries] of Object.entries(manifest.groups)) {
    if (!entries.length) continue;
    lines.push(`## ${group}（${entries.length} 段）`, '');
    lines.push('| 脚本 | 大小 | 全局对象 | 日志标签 | 依赖 |', '|---|---|---|---|---|');
    for (const e of entries) {
      const code = fs.readFileSync(path.join(ROOT, group, e.file), 'utf8');
      const d = describe(code);
      lines.push(`| \`${e.file}\` | ${e.chars} | ${d.globals.join('<br>') || '—'} | ${d.labels.join('<br>') || '—'} | ${d.deps.join('、') || '—'} |`);
      total++;
    }
    lines.push('');
  }
  lines.push(`共 ${total} 段；跳过 ${manifest.skipped.length} 段（原型/窗口劫持）。`);
  fs.writeFileSync(OUT, lines.join('\n'));
  console.log(`-> ${path.relative(process.cwd(), OUT)}  ${total} 段`);
}

main();
