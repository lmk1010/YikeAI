// 接口层：只访问同源接口；登录令牌只存 sessionStorage（关闭标签页即失效），不进 localStorage。
const TOKEN_KEY='yike_admin_token';
export const token={get:()=>sessionStorage.getItem(TOKEN_KEY),set:v=>sessionStorage.setItem(TOKEN_KEY,v),clear:()=>sessionStorage.removeItem(TOKEN_KEY)};
export class ApiError extends Error{constructor(status,code,message){super(message);this.status=status;this.code=code;}}
let onUnauthorized=()=>{};
export const setUnauthorizedHandler=fn=>{onUnauthorized=fn;};

export async function api(path,{method,json,auth=true}={}){
 const headers={};
 if(json!==undefined)headers['content-type']='application/json';
 const t=token.get();
 if(auth&&t)headers.authorization='Bearer '+t;
 let res;
 try{res=await fetch(path,{method:method||(json!==undefined?'POST':'GET'),headers,body:json!==undefined?JSON.stringify(json):undefined,credentials:'omit',cache:'no-store',redirect:'error'});}
 catch{throw new ApiError(0,'network','网络异常，请检查连接后重试');}
 let data=null;try{data=await res.json();}catch{}
 if(res.ok)return data;
 const err=new ApiError(res.status,data?.error?.code||'error',data?.error?.message||('请求失败（'+res.status+'）'));
 if(auth&&res.status===401){token.clear();onUnauthorized('登录已失效，请重新登录');}
 throw err;
}

// 读接口的短缓存（30 秒），写操作后调用 invalidate()
const cache=new Map();
export async function load(path,{fresh=false}={}){
 const hit=cache.get(path);
 if(!fresh&&hit&&Date.now()-hit.at<30000)return hit.promise;
 const promise=api(path);
 cache.set(path,{at:Date.now(),promise});
 promise.catch(()=>cache.delete(path));
 return promise;
}
export const invalidate=()=>cache.clear();
export const userPath=(username,action)=>'/v1/admin/users/'+encodeURIComponent(username)+'/'+action;
