'use strict';

/**
 * 把逆向得到的注入脚本复制进本项目 vendor 目录，并按平台分组。
 *
 * 来源：zhike-rea/evidence/js（智客AI v3.0.75 主程序内提取的 UTF-16 字符串）
 *
 * 分组规则：先按平台关键词判定归属，都不命中且长度 > 400 的进 common。
 * 改写 XMLHttpRequest / WebSocket 原型、覆盖 window.open、document.write 的片段默认跳过。
 */

const fs = require('fs');
const path = require('path');

const SRC = process.env.ZHIKE_EVIDENCE || '~/AI/Project/text/zhike-rea/evidence/js';
const OUT = path.join(__dirname, '../src/injected/vendor');

// 顺序敏感：pdd 放在最前，因为 latitude/mercury/plateau 是拼多多内部接口前缀
const PLATFORMS = [
  ['pdd', /pinduoduo|mms\.pdd|__zkPdd|pddAftersale|pddPopupGuard|__pddChatUids|拼多多/i],
  ['douyin', /jinritemai|fxg\.|pigeon|__zkDd|千帆|抖店|抖音|ecom-vmok/i],
  ['xhs', /xiaohongshu|ark\.|edith|walle|__zhikeXhs|小红书/i],
  ['kuaishou', /kwaixiaodian|kuaishou|__zhikeKuaishou|快手/i],
  ['taobao', /taobao|tmall|qianniu|myseller|千牛|淘工厂|小时达|淘宝|__zhikeTaobao|\/latitude\/|\/mercury\/|\/plateau\//i],
  ['jd', /dongdong|jd\.com|__jdWs|__jdPending|京东/i],
  ['wechat', /wxqcloud|store\.weixin|channels\.weixin|视频号|微信小店/i]
];

const DANGER = /XMLHttpRequest\.prototype|WebSocket\.prototype|window\.open\s*=|document\.write|Object\.defineProperty\(window/;

function header(file, chars, group) {
  return [
    '/*',
    ' * vendor: 来自智客AI v3.0.75 的注入脚本（逆向提取，仅内部研究用）',
    ` * 原始片段: ${file} (${chars} 字符)`,
    ` * 分组: ${group}`,
    ' * 由 scripts/vendorize.js 自动导入，请勿手工修改。',
    ' */',
    ''
  ].join('\n');
}

function main() {
  const index = JSON.parse(fs.readFileSync(path.join(SRC, 'INDEX.json'), 'utf8'));
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  const manifest = { generatedAt: new Date().toISOString(), source: SRC, groups: {}, skipped: [], templates: [] };
  for (const [id] of PLATFORMS) manifest.groups[id] = [];
  manifest.groups.common = [];

  for (const row of index) {
    const code = fs.readFileSync(path.join(SRC, row.file), 'utf8');
    const name = row.file.replace(/[^\w.-]/g, '_');

    if (DANGER.test(code)) {
      manifest.skipped.push({ file: row.file, reason: 'prototype/window 劫持', chars: row.chars });
      continue;
    }

    let group = PLATFORMS.find(([, re]) => re.test(code));
    group = group ? group[0] : (code.length > 400 ? 'common' : null);
    if (!group) continue;

    fs.mkdirSync(path.join(OUT, group), { recursive: true });
    fs.writeFileSync(path.join(OUT, group, name), header(row.file, row.chars, group) + code);
    manifest.groups[group].push({ file: name, origin: row.file, chars: row.chars });
  }

  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
  const summary = Object.entries(manifest.groups).map(([k, v]) => `${k}:${v.length}`).join(' ');
  console.log(`${summary} | 跳过 ${manifest.skipped.length}`);
}

main();
