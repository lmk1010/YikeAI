'use strict';
const { DatabaseSync } = require('node:sqlite');
const { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify }=require('node:util');
const { mkdirSync }=require('node:fs');
const { isAbsolute, join }=require('node:path');
const derive=promisify(scrypt), cost={N:32768,r:8,p:1,maxmem:64*1024*1024};
const digest=token=>createHash('sha256').update(token).digest('hex');
function environmentDir(){const dir=process.env.AUTH_DATA_DIR||join(__dirname,'data');if(!isAbsolute(dir))throw Error('AUTH_DATA_DIR 必须为绝对路径');return dir;}
function normalize(value){return typeof value==='string'?value.trim().toLowerCase():''}
function validName(s){return /^[a-z0-9][a-z0-9._-]{2,47}$/.test(s);}
function validPassword(s){return typeof s==='string'&&s.length>=12&&s.length<=128&&Buffer.byteLength(s)<=512;}
function profile(row){return {id:row.id,username:row.username,role:row.role};}
async function hash(password,salt){return Buffer.from(await derive(password,salt,32,cost));}
const MAX_SESSION_AGE_MS=7*86400000;
function openStore({dir=environmentDir(),now=Date.now,ttlMs=24*3600000}={}){
 if(!Number.isSafeInteger(ttlMs)||ttlMs<1||ttlMs>24*3600000)throw Error('会话时长无效');
 mkdirSync(dir,{recursive:true,mode:0o700});
 const db=new DatabaseSync(join(dir,'account.sqlite'));db.exec(`
 PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE, salt BLOB NOT NULL, hash BLOB NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('operator','admin')),enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1))
 );
 CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,created_at INTEGER NOT NULL
 );
 CREATE INDEX IF NOT EXISTS by_user ON sessions(user_id,created_at);
 CREATE INDEX IF NOT EXISTS by_expiry ON sessions(expires_at);
 -- 账号元数据（创建/最近登录/改密时间），后台展示用；旧账号这些字段为空。
 CREATE TABLE IF NOT EXISTS user_meta (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER, last_login_at INTEGER, password_changed_at INTEGER
 );
 `);
 const dummySalt=randomBytes(16),dummyHash=randomBytes(32);
 const sql=s=>db.prepare(s),userByName=sql('SELECT * FROM users WHERE username=?');
 function tx(fn){db.exec('BEGIN IMMEDIATE');try{const value=fn();db.exec('COMMIT');return value}catch(e){db.exec('ROLLBACK');throw e}}
 async function create(username,password,role='operator'){
  username=normalize(username);
  if(!validName(username)||!validPassword(password)||!['operator','admin'].includes(role))throw Error('账号、密码或角色不符合要求');
  const salt=randomBytes(16),sum=await hash(password,salt),id=randomUUID();
  try{
   const r=sql('INSERT INTO users(id,username,salt,hash,role) VALUES(?,?,?,?,?) ON CONFLICT(username) DO NOTHING').run(id,username,salt,sum,role);
   if(!r.changes)throw Error('账号已存在');
   sql('INSERT OR IGNORE INTO user_meta(user_id,created_at) VALUES(?,?)').run(id,now());
   return {id,username,role};
  }finally{sum.fill(0);}
 }
 async function login(username,password){
  const name=normalize(username);const row=validName(name)?userByName.get(name):null;
  if(!validPassword(password))return null;
  const candidate=await hash(password,row?.salt||dummySalt);
  const correct=timingSafeEqual(candidate,row?.hash||dummyHash);candidate.fill(0);
  if(!row||!correct)return null;
  return tx(()=>{
   const live=sql('SELECT id,username,role,enabled FROM users WHERE id=? AND hash=?').get(row.id,row.hash);
   if(!live?.enabled)return null;
   const t=now(),expiresAt=t+ttlMs,token=randomBytes(32).toString('base64url');
   sql('DELETE FROM sessions WHERE expires_at<=?').run(t);
   sql('INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)').run(digest(token),live.id,expiresAt,t);
   sql('DELETE FROM sessions WHERE user_id=? AND rowid NOT IN (SELECT rowid FROM sessions WHERE user_id=? ORDER BY created_at DESC,rowid DESC LIMIT 8)').run(live.id,live.id);
   sql('INSERT INTO user_meta(user_id,last_login_at) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET last_login_at=excluded.last_login_at').run(live.id,t);
   return {token,expiresAt,user:profile(live)};
  });
 }
 // 滑动续期：令牌仍有效时把到期时间延长一个周期，正在使用的账号不会因为固定时长而被迫重新登录。
 function renew(token){
  if(typeof token!=='string'||!/^[\w-]{43}$/.test(token))return null;
  const t=now(),expiresAt=t+ttlMs;
  const row=sql('UPDATE sessions SET expires_at=MIN(MAX(expires_at,?),created_at+?) WHERE token_hash=? AND expires_at>? AND created_at>? AND EXISTS (SELECT 1 FROM users u WHERE u.id=sessions.user_id AND u.enabled=1) RETURNING expires_at AS expiresAt').get(expiresAt,MAX_SESSION_AGE_MS,digest(token),t,t-MAX_SESSION_AGE_MS);
  return row?.expiresAt??null;
 }
 function current(token){
  if(typeof token!=='string'||!/^[\w-]{43}$/.test(token))return null;
  const row=sql('SELECT u.id,u.username,u.role,s.expires_at AS expiresAt FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND u.enabled=1 AND s.expires_at>?').get(digest(token),now());
  return row?{user:profile(row),expiresAt:row.expiresAt}:null;
 }
 function logout(token){if(!current(token))return false;return !!sql('DELETE FROM sessions WHERE token_hash=?').run(digest(token)).changes;}
 function manage(username,action){const name=normalize(username);
  if(!validName(name)||!['revoke','disable','enable'].includes(action))throw Error('命令格式不正确');
  return tx(()=>{const row=userByName.get(name);if(!row)throw Error('账号不存在');
   if(action!=='enable')sql('DELETE FROM sessions WHERE user_id=?').run(row.id);
   if(action!=='revoke')sql('UPDATE users SET enabled=? WHERE id=?').run(action==='enable'?1:0,row.id);
   return true;
  });
 }
 // 后台：账号列表（不含盐/摘要）。最近登录优先取元数据，旧数据回退到现存会话中最晚的创建时间。
 function listUsers(){
  const t=now();
  return sql(`SELECT u.id,u.username,u.role,u.enabled,m.created_at AS createdAt,
   COALESCE(m.last_login_at,(SELECT MAX(created_at) FROM sessions s WHERE s.user_id=u.id)) AS lastLoginAt,
   (SELECT COUNT(*) FROM sessions s WHERE s.user_id=u.id AND s.expires_at>?) AS activeSessions
   FROM users u LEFT JOIN user_meta m ON m.user_id=u.id ORDER BY u.username LIMIT 1000`).all(t)
   .map(r=>({id:r.id,username:r.username,role:r.role,enabled:!!r.enabled,createdAt:r.createdAt??null,lastLoginAt:r.lastLoginAt??null,activeSessions:Number(r.activeSessions)||0}));
 }
 // 管理员重置密码：换盐换摘要，并撤销该账号全部会话。
 async function resetPassword(username,password){
  const name=normalize(username);
  if(!validName(name)||!validPassword(password))throw Error('账号或密码不符合要求');
  const salt=randomBytes(16),sum=await hash(password,salt);
  try{
   return tx(()=>{const row=userByName.get(name);if(!row)throw Error('账号不存在');
    sql('UPDATE users SET salt=?,hash=? WHERE id=?').run(salt,sum,row.id);
    sql('DELETE FROM sessions WHERE user_id=?').run(row.id);
    sql('INSERT INTO user_meta(user_id,password_changed_at) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET password_changed_at=excluded.password_changed_at').run(row.id,now());
    return true;
   });
  }finally{sum.fill(0);}
 }
 // 用户自助改密：校验当前会话与旧密码，成功后撤销除当前令牌外的所有会话。
 // 返回 'ok' | 'invalid_session' | 'wrong_password'。
 async function changePassword(token,oldPassword,newPassword){
  const cur=current(token);if(!cur)return 'invalid_session';
  if(!validPassword(oldPassword)||!validPassword(newPassword))return 'wrong_password';
  const row=sql('SELECT id,salt,hash FROM users WHERE id=?').get(cur.user.id);if(!row)return 'invalid_session';
  const candidate=await hash(oldPassword,row.salt);const correct=timingSafeEqual(candidate,row.hash);candidate.fill(0);
  if(!correct)return 'wrong_password';
  const salt=randomBytes(16),sum=await hash(newPassword,salt);
  try{
   return tx(()=>{
    // 期间密码被他人改过、账号被停用或令牌被撤销，都不写入
    const live=sql('SELECT id FROM users WHERE id=? AND hash=? AND enabled=1').get(row.id,row.hash);if(!live)return 'wrong_password';
    if(!sql('SELECT 1 AS x FROM sessions WHERE token_hash=? AND user_id=? AND expires_at>?').get(digest(token),row.id,now()))return 'invalid_session';
    sql('UPDATE users SET salt=?,hash=? WHERE id=?').run(salt,sum,row.id);
    sql('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').run(row.id,digest(token));
    sql('INSERT INTO user_meta(user_id,password_changed_at) VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET password_changed_at=excluded.password_changed_at').run(row.id,now());
    return 'ok';
   });
  }finally{sum.fill(0);}
 }
 return {ready:()=>sql('SELECT 1 FROM users LIMIT 0').all(),create,login,current,renew,logout,manage,listUsers,resetPassword,changePassword,close:()=>db.close()};
}
module.exports={openStore,environmentDir,validName,validPassword,normalize,hashPassword:hash};
