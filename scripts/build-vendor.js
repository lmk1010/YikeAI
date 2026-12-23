'use strict';

/**
 * 把 vendor/<platform> 打成单个 bundle，但不在文件里无条件执行。
 *
 * 产物暴露 window.__yikeVendor：
 *   .groups            有哪些分组
 *   .counts            每组段数
 *   .load(name)        执行某一组（每段单独 try/catch）
 *   .report            已加载的段与错误
 *
 * 这样一个 bundle 只注入一次，页面属于哪个平台就加载哪一组，
 * 不会把抖音的脚本塞进拼多多页面。
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../src/injected/vendor');
const OUT = path.join(__dirname, '../src/injected/vendor.bundle.js');

const ORDER = ['common', 'pdd', 'douyin', 'xhs', 'kuaishou', 'taobao', 'jd', 'wechat'];

const TEMPLATE_HINT = /__OPTIONS__|__PAYLOAD__|__UID__|__TARGET__|@[A-Z_]{3,}@|@IDX@/;

function parses(code) {
  if (TEMPLATE_HINT.test(code)) return false;
  try {
    // eslint-disable-next-line no-new-func
    new Function(code);
    return true;
  } catch {
    return false;
  }
}

function body(entry, group) {
  const code = fs.readFileSync(path.join(ROOT, group, entry.file), 'utf8');
  return `
    function () {
      // ${group}/${entry.file} (origin: ${entry.origin}, ${entry.chars} chars)
      ${code}
    }`;
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const groups = {};
  const templates = [];
  const counts = {};

  for (const group of ORDER) {
    const list = manifest.groups[group] || [];
    const usable = [];
    for (const entry of list) {
      const code = fs.readFileSync(path.join(ROOT, group, entry.file), 'utf8');
      if (parses(code)) usable.push(entry);
      else templates.push(`${group}/${entry.file}`);
    }
    groups[group] = usable;
    counts[group] = usable.length;
  }

  const parts = [];
  parts.push(`(function () {
  if (window.__yikeVendor && window.__yikeVendor.version >= 2) return 'already';

  var GROUPS = {`);
  for (const group of ORDER) {
    if (!groups[group].length) continue;
    parts.push(`    ${group}: [${groups[group].map((e) => body(e, group)).join(',')}],`);
  }
  parts.push(`  };

  // 他们宿主约定的队列：vendor 片段会包 q.next() 并读 .uid/.name
  if (!window.__zkPddPositionQueue || Array.isArray(window.__zkPddPositionQueue)) {
    window.__zkPddPositionQueue = {
      __yikeQueue: true, __producer: null, __items: [],
      push: function (i) { this.__items.push(i); return this.__items.length; },
      size: function () { return this.__items.length; },
      next: function () {
        if (typeof this.__producer === 'function') { try { return this.__producer(); } catch (e) { return null; } }
        return this.__items.length ? this.__items.shift() : null;
      },
      dump: function () { return { items: this.__items.slice(), producer: typeof this.__producer === 'function' }; }
    };
  }
  if (!window.__pddChatUids) window.__pddChatUids = [];

  var report = { version: 2, loaded: {}, errors: [], templates: ${JSON.stringify(templates)} };
  var counts = ${JSON.stringify(counts)};

  function load(name) {
    var list = GROUPS[name] || [];
    if (!report.loaded[name]) report.loaded[name] = [];
    for (var i = 0; i < list.length; i++) {
      try {
        list[i].call(window);
        report.loaded[name].push(i);
      } catch (e) {
        report.errors.push(name + '#' + i + ': ' + (e && e.message));
      }
    }
    return report.loaded[name].length;
  }

  window.__yikeVendor = {
    version: 2,
    groups: Object.keys(GROUPS),
    counts: counts,
    load: load,
    report: report
  };

  return 'ready:' + Object.keys(GROUPS).map(function (k) { return k + '=' + counts[k]; }).join(',');
})();`);

  fs.writeFileSync(OUT, parts.join('\n'));
  const size = fs.statSync(OUT).size;
  console.log(`bundle -> ${path.relative(process.cwd(), OUT)} ${(size / 1024).toFixed(0)} KB`);
  console.log('groups:', Object.entries(counts).filter(([, n]) => n).map(([k, n]) => `${k}=${n}`).join(' '));
  if (templates.length) console.log('templates skipped:', templates.length);
}

main();
