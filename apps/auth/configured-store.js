'use strict';
function openConfiguredStore(env=process.env) {
  const driver=env.AUTH_DB ?? 'sqlite';
  if(driver==='sqlite')return require('./store').openStore();
  if(driver==='mysql')return require('./mysql-store').openMySQLStore(require('./mysql-store').connectionConfig(env));
  throw Error('AUTH_DB 仅支持 sqlite 或 mysql；未回退到其他账号库。');
}
module.exports={openConfiguredStore};
