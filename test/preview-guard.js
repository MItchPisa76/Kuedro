(() => {
  const prefix = 'kuedro-sdk-preview:';
  for (const name of ['localStorage','sessionStorage']) {
    const native = window[name];
    const keys = () => Array.from({length:native.length}, (_,i)=>native.key(i)).filter(k=>k?.startsWith(prefix)).map(k=>k.slice(prefix.length));
    const methods = {getItem:k=>native.getItem(prefix+k),setItem:(k,v)=>native.setItem(prefix+k,String(v)),removeItem:k=>native.removeItem(prefix+k),key:i=>keys()[i]??null,clear:()=>keys().forEach(k=>native.removeItem(prefix+k))};
    const scoped = new Proxy({}, {get:(_,p)=>p==='length'?keys().length:p in methods?methods[p]:typeof p==='string'?methods.getItem(p):undefined,set:(_,p,v)=>{methods.setItem(p,v);return true;},deleteProperty:(_,p)=>{methods.removeItem(p);return true;}});
    Object.defineProperty(window,name,{value:scoped,configurable:false});
  }
})();