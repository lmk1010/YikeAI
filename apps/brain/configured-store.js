'use strict';
// BRAIN_DB=mysql|memory；未设置时：配置了 MySQL 地址/套接字就用 MySQL，否则用内存（仅本机开发）。
// 线上 compose 显式设 BRAIN_DB=mysql，MySQL 配置错误时直接启动失败，不会静默退回内存。
function openConfiguredStore(env=process.env){
 const driver=env.BRAIN_DB??(env.MYSQL_HOST||env.MYSQL_SOCKET_PATH?'mysql':'memory');
 if(driver==='memory')return require('./store').openMemoryStore();
 if(driver==='mysql'){const m=require('./mysql-store');return m.openMySQLStore(m.connectionConfig(env));}
 throw Error('BRAIN_DB 仅支持 mysql 或 memory');
}
module.exports={openConfiguredStore};
