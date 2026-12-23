'use strict';
// 生成签名更新 manifest（部署侧用，私钥不进仓库）：
//   node scripts/make-update-manifest.cjs --envelope pkg.json --key ~/.neox/yike-update/signing-key.pem \
//        --out dist-update --base-url https://<host>/update [--app-version 0.2.0 --app-notes '...']
// envelope 形状：{"version":"0.1.1","platforms":{"douyin":"<适配器源码>","pdd":"<适配器源码>"}}
// 产物：dist-update/scripts-<version>.json + dist-update/manifest.json；rsync 到官网 update/ 目录即生效。
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i >= 0 ? process.argv[i + 1] : d; };
const envelopePath = arg('envelope'), keyPath = arg('key'), outDir = arg('out', 'dist-update'), baseUrl = String(arg('base-url', '')).replace(/\/+$/, '');
if (!envelopePath || !keyPath || !baseUrl.startsWith('https://')) { console.error('用法见文件头注释；--base-url 必须 https'); process.exit(1); }
const buf = fs.readFileSync(envelopePath);
const env = JSON.parse(buf.toString('utf8'));
if (!env.version || !env.platforms) { console.error('envelope 需含 version 与 platforms'); process.exit(1); }
const sha = crypto.createHash('sha256').update(buf).digest('hex');
const key = fs.readFileSync(keyPath, 'utf8');
const sig = crypto.sign(null, Buffer.from(sha, 'utf8'), key).toString('base64');
const file = 'scripts-' + env.version.replace(/[^0-9A-Za-z.\-]/g, '') + '.json';
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, file), buf);
const manifest = {
  app: { version: arg('app-version', ''), notes: arg('app-notes', ''), url: arg('app-url', '') },
  scripts: { version: env.version, url: baseUrl + '/' + file, sha256: sha, signature: sig },
};
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log('已生成', path.join(outDir, 'manifest.json'), '与', file);
console.log('sha256', sha);