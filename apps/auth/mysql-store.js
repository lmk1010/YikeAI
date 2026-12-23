'use strict';
const fs=require('node:fs'),path=require('node:path'),net=require('node:net');
const {randomBytes,randomUUID,createHash,timingSafeEqual}=require('node:crypto');
const {normalize,validName,validPassword,hashPassword}=require('./store');

function fileSecret(location) {
  if(!path.isAbsolute(location))throw Error('认证服务配置文件须用绝对路径');
  const b=fs.readFileSync(location);
  if(b.length>65536)throw Error('认证服务配置文件过大');
  return b.toString('utf8');
}
function connectionConfig(env) {
  const {MYSQL_HOST:host,MYSQL_DATABASE:database,MYSQL_USER:user}=env;
  const port=Number(env.MYSQL_PORT||3306);
  if(!host||!database||!user||user.toLowerCase()==='root'||!Number.isInteger(port)||port<1||port>65535)
    throw Error('缺少有效的 MySQL 地址、端口、目标库或专用运行账号（不可使用 root）。');
  const password=env.MYSQL_PASSWORD_FILE?fileSecret(env.MYSQL_PASSWORD_FILE).replace(/\r?\n$/,''):env.MYSQL_PASSWORD;
  if(!password)throw Error('须设置 MySQL 运行账号密码文件或密码');
  let ssl,serverPublicKey,socketPath;
  if(env.MYSQL_SOCKET_PATH){
    socketPath=env.MYSQL_SOCKET_PATH;
    if(!path.isAbsolute(socketPath)||env.MYSQL_TLS_CA_FILE)throw Error('MySQL 本机套接字须为绝对路径，不能同时指定远程 TLS 配置。');
  }else if(env.MYSQL_TLS_CA_FILE || env.MYSQL_PRIVATE_NETWORK!=='1') {
    if(net.isIP(host))throw Error('访问外部数据库请使用匹配 TLS 证书的 DNS 主机名。');
    ssl={minVersion:'TLSv1.2',rejectUnauthorized:true,verifyIdentity:true};
    if(env.MYSQL_TLS_CA_FILE)ssl.ca=fileSecret(env.MYSQL_TLS_CA_FILE);
  } else {
    if(!env.MYSQL_SERVER_PUBLIC_KEY_FILE)throw Error('私网明文 TCP 须固定经核验的服务器 RSA 公钥；建议使用本机套接字或 TLS。');
    serverPublicKey=fileSecret(env.MYSQL_SERVER_PUBLIC_KEY_FILE);
  }
  return {host,port,database,user,password,ssl,socketPath,serverPublicKey,allowPublicKeyRetrieval:false,connectTimeout:2200,connectionLimit:6,queueLimit:12,waitForConnections:true,
    supportBigNumbers:true,bigNumberStrings:true,multipleStatements:false,charset:'utf8mb4',timezone:'Z',flags:'-LOCAL_FILES'};
}
const digest=s=>createHash('sha256').update(s).digest(), validToken=t=>typeof t==='string'&&/^[\w-]{43}$/.test(t);
const publicUser=r=>({id:r.id,username:r.username,role:r.role});
const MAX_SESSION_AGE_MS=7*86400000;
function openMySQLStore(options,{now=Date.now,ttlMs=24*3600000}={}) {
  if(!Number.isSafeInteger(ttlMs)||ttlMs<1||ttlMs>24*3600000)throw Error('会话时长无效');
  const pool=require('mysql2/promise').createPool(options);
  const dummySalt=randomBytes(16),dummyHash=randomBytes(32);
  const execute=async(db,sql,values=[])=> (await db.execute({sql,timeout:3500},values))[0];
  const first=async(...a)=>(await execute(...a))[0];
  const ready=async()=>{
    // Parses/authorizes the real columns too; no user/session data is read or returned.
    const row=await first(pool,'SELECT MAX(m.version) AS version FROM yike_auth_schema m LEFT JOIN (SELECT id,username,salt,password_hash,role,enabled FROM yike_users LIMIT 0) u ON TRUE LEFT JOIN (SELECT id,token_hash,user_id,expires_at,created_at FROM yike_sessions LIMIT 0) s ON TRUE');
    if(Number(row?.version)!==1)throw Error('MySQL 认证数据库版本不兼容');
    return true;
  };
  async function tx(fn) {
    const conn=await pool.getConnection(); let canReuse=true;
    try {
      await execute(conn,'SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
      await conn.beginTransaction();
      const result=await fn(conn);
      await conn.commit();return result;
    } catch(err) {
      try{await conn.rollback();}catch{canReuse=false;conn.destroy();}
      throw err;
    }finally{if(canReuse)conn.release();}
  }
  async function create(raw,password,role='operator') {
    const username=normalize(raw);
    if(!validName(username)||!validPassword(password)||!['operator','admin'].includes(role))throw Error('账号、密码或角色不符合要求');
    const salt=randomBytes(16),sum=await hashPassword(password,salt),id=randomUUID();
    try{await execute(pool,'INSERT INTO yike_users(id,username,salt,password_hash,role) VALUES(?,?,?,?,?)',[id,username,salt,sum,role]);}
    catch(err){if(err.code==='ER_DUP_ENTRY')throw Error('账号已存在');throw err;}finally{sum.fill(0);}
    await touchMeta(id,'created_at',now());
    return{id,username,role};
  }
  // 账号元数据表 yike_user_meta 由 sql/002-user-meta.sql 创建。尽力写入：表未迁移时不影响建号、登录、改密。
  async function touchMeta(userId,column,value){
    if(!['created_at','last_login_at','password_changed_at'].includes(column))throw Error('元数据列无效');
    try{await execute(pool,`INSERT INTO yike_user_meta(user_id,${column}) VALUES(?,?) AS n ON DUPLICATE KEY UPDATE ${column}=n.${column}`,[userId,value]);}
    catch(err){if(err.code!=='ER_NO_SUCH_TABLE')console.error('[auth] 写入账号元数据失败',err.code||'error');}
  }
  async function login(raw,password) {
    const name=normalize(raw);
    if(!validPassword(password))return null;
    const row=validName(name)?await first(pool,'SELECT id,salt,password_hash FROM yike_users WHERE username=?',[name]):null;
    const result=await hashPassword(password,row?.salt||dummySalt);
    const match=timingSafeEqual(result,row?.password_hash||dummyHash);result.fill(0);
    if(!row||!match)return null;
    return tx(async conn=>{
      // All grant/revoke/disable operations first serialize on this user. No global cleanup or cross-user locks.
      const live=await first(conn,'SELECT id,username,role,enabled FROM yike_users WHERE id=? AND password_hash=? FOR UPDATE',[row.id,row.password_hash]);
      if(!live?.enabled)return null;
      const t=now(),expiresAt=t+ttlMs,token=randomBytes(32).toString('base64url');
      await execute(conn,'DELETE FROM yike_sessions WHERE user_id=? AND expires_at<=?',[live.id,t]);
      await execute(conn,'INSERT INTO yike_sessions(token_hash,user_id,expires_at,created_at) VALUES(?,?,?,?)',[digest(token),live.id,expiresAt,t]);
      const cutoff=await first(conn,'SELECT id FROM yike_sessions WHERE user_id=? ORDER BY id DESC LIMIT 8,1',[live.id]);
      if(cutoff)await execute(conn,'DELETE FROM yike_sessions WHERE user_id=? AND id<=?',[live.id,cutoff.id]);
      return{token,expiresAt,user:publicUser(live)};
    }).then(async session=>{if(session)await touchMeta(session.user.id,'last_login_at',session.expiresAt-ttlMs);return session;});
  }
  // 滑动续期：令牌仍有效时把到期时间延长一个周期，正在使用的账号不会因为固定时长而被迫重新登录。
  async function renew(token) {
   if(!validToken(token))return null;
   const t=now(),expiresAt=t+ttlMs;
   await execute(pool,'UPDATE yike_sessions s JOIN yike_users u ON u.id=s.user_id SET s.expires_at=LEAST(GREATEST(s.expires_at,?),s.created_at+?) WHERE s.token_hash=? AND s.expires_at>? AND s.created_at>? AND u.enabled=1',[expiresAt,MAX_SESSION_AGE_MS,digest(token),t,t-MAX_SESSION_AGE_MS]);
   return (await current(token))?.expiresAt??null;
  }
  async function current(token) {
    if(!validToken(token))return null;
    const row=await first(pool,'SELECT u.id,u.username,u.role,s.expires_at AS expiresAt FROM yike_sessions s JOIN yike_users u ON u.id=s.user_id WHERE s.token_hash=? AND u.enabled=1 AND s.expires_at>?',[digest(token),now()]);
    return row?{user:publicUser(row),expiresAt:Number(row.expiresAt)}:null;
  }
  async function logout(token) {
    if(!validToken(token))return false;
    return (await execute(pool,'DELETE FROM yike_sessions WHERE token_hash=? AND expires_at>?',[digest(token),now()])).affectedRows===1;
  }
  async function manage(raw,action) {
    const name=normalize(raw);if(!validName(name)||!['revoke','disable','enable'].includes(action))throw Error('命令格式不正确');
    return tx(async conn=>{
      const row=await first(conn,'SELECT id FROM yike_users WHERE username=? FOR UPDATE',[name]);
      if(!row)throw Error('账号不存在');
      if(action!=='enable')await execute(conn,'DELETE FROM yike_sessions WHERE user_id=?',[row.id]);
      if(action!=='revoke')await execute(conn,'UPDATE yike_users SET enabled=? WHERE id=?',[action==='enable'?1:0,row.id]);
      return true;
    });
  }
  // 后台：账号列表（不含盐/摘要）。元数据表缺失时退回只用会话推断最近登录。
  async function listUsers() {
    const t=now(),tail=`(SELECT COUNT(*) FROM yike_sessions s WHERE s.user_id=u.id AND s.expires_at>?) AS activeSessions FROM yike_users u`;
    let rows;
    try{rows=await execute(pool,`SELECT u.id,u.username,u.role,u.enabled,m.created_at AS createdAt,COALESCE(m.last_login_at,(SELECT MAX(s.created_at) FROM yike_sessions s WHERE s.user_id=u.id)) AS lastLoginAt,${tail} LEFT JOIN yike_user_meta m ON m.user_id=u.id ORDER BY u.username LIMIT 1000`,[t]);}
    catch(err){
      if(err.code!=='ER_NO_SUCH_TABLE')throw err;
      rows=await execute(pool,`SELECT u.id,u.username,u.role,u.enabled,NULL AS createdAt,(SELECT MAX(s.created_at) FROM yike_sessions s WHERE s.user_id=u.id) AS lastLoginAt,${tail} ORDER BY u.username LIMIT 1000`,[t]);
    }
    const n=v=>v==null?null:Number(v);
    return rows.map(r=>({id:r.id,username:r.username,role:r.role,enabled:!!Number(r.enabled),createdAt:n(r.createdAt),lastLoginAt:n(r.lastLoginAt),activeSessions:Number(r.activeSessions)||0}));
  }
  // 管理员重置密码：换盐换摘要并撤销该账号全部会话（同一事务，行锁与登录互斥）。
  async function resetPassword(raw,password) {
    const name=normalize(raw);
    if(!validName(name)||!validPassword(password))throw Error('账号或密码不符合要求');
    const salt=randomBytes(16),sum=await hashPassword(password,salt);let id;
    try{
      await tx(async conn=>{
        const row=await first(conn,'SELECT id FROM yike_users WHERE username=? FOR UPDATE',[name]);
        if(!row)throw Error('账号不存在');id=row.id;
        await execute(conn,'UPDATE yike_users SET salt=?,password_hash=? WHERE id=?',[salt,sum,row.id]);
        await execute(conn,'DELETE FROM yike_sessions WHERE user_id=?',[row.id]);
      });
    }finally{sum.fill(0);}
    await touchMeta(id,'password_changed_at',now());
    return true;
  }
  // 用户自助改密：返回 'ok' | 'invalid_session' | 'wrong_password'；成功后只保留当前令牌。
  async function changePassword(token,oldPassword,newPassword) {
    const cur=await current(token);if(!cur)return 'invalid_session';
    if(!validPassword(oldPassword)||!validPassword(newPassword))return 'wrong_password';
    const row=await first(pool,'SELECT id,salt,password_hash FROM yike_users WHERE id=?',[cur.user.id]);if(!row)return 'invalid_session';
    const candidate=await hashPassword(oldPassword,row.salt);const match=timingSafeEqual(candidate,row.password_hash);candidate.fill(0);
    if(!match)return 'wrong_password';
    const salt=randomBytes(16),sum=await hashPassword(newPassword,salt);let result;
    try{
      result=await tx(async conn=>{
        const live=await first(conn,'SELECT id FROM yike_users WHERE id=? AND password_hash=? AND enabled=1 FOR UPDATE',[row.id,row.password_hash]);
        if(!live)return 'wrong_password';
        const mine=await first(conn,'SELECT id FROM yike_sessions WHERE token_hash=? AND user_id=? AND expires_at>?',[digest(token),row.id,now()]);
        if(!mine)return 'invalid_session';
        await execute(conn,'UPDATE yike_users SET salt=?,password_hash=? WHERE id=?',[salt,sum,row.id]);
        await execute(conn,'DELETE FROM yike_sessions WHERE user_id=? AND id<>?',[row.id,mine.id]);
        return 'ok';
      });
    }finally{sum.fill(0);}
    if(result==='ok')await touchMeta(row.id,'password_changed_at',now());
    return result;
  }
  // A mismatched/incomplete schema must not be usable even if the HTTP port is already listening.
  const checked=fn=>async(...args)=>{await ready();return fn(...args);};
  return{ready,create:checked(create),login:checked(login),current:checked(current),renew:checked(renew),logout:checked(logout),manage:checked(manage),listUsers:checked(listUsers),resetPassword:checked(resetPassword),changePassword:checked(changePassword),close:()=>pool.end()};
}
module.exports={connectionConfig,openMySQLStore};
