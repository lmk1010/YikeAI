'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function createStore(dir){
function file() {
  return path.join(dir, 'shops.json');
}

function read() {
  try {
    const raw = fs.readFileSync(file(), 'utf8');
    const data = JSON.parse(raw);
    if(!Array.isArray(data.shops))throw new Error('店铺格式无效');
    return data.shops;
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw new Error('店铺配置无法读取，原文件已保留');
  }
}

function write(shops) {
  const target = file();
  fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  const tmp=target+'.'+crypto.randomUUID();
  try{fs.writeFileSync(tmp,JSON.stringify({shops},null,2),{mode:0o600});fs.renameSync(tmp,target)}finally{fs.rmSync(tmp,{force:true})}
}

function list() {
  return read();
}

function add({ platform, name }) {
  if (!platform) throw new Error('platform is required');
  if (typeof name!=='string'||!name.trim()||name.trim().length>80) throw new Error('店铺名称需为 1–80 个字符');
  const shops = read();
  const shop = {
    id: crypto.randomUUID(),
    platform,
    name: String(name).trim(),
    createdAt: Date.now()
  };
  shops.push(shop);
  write(shops);
  return shop;
}

function remove(id) {
  const shops = read().filter((s) => s.id !== id);
  write(shops);
  return shops;
}

function get(id) {
  return read().find((s) => s.id === id) || null;
}

return { list, add, remove, get, file };
}
module.exports={createStore};
