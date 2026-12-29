/* LTA Connect outside Claude: downloads + Supabase sync */
(function(){
  if(window.claude && window.claude.__lta)return;
  var URL_='https://ocetyltvdvthercuczwj.supabase.co';
  var KEY='sb_publishable_OgtEypcpOxE9bYfVIzgFEg_ufw4iPS4';
  var client=null, profile=null, authPromise=null;

  var types={json:'application/json',html:'text/html',pdf:'application/pdf',csv:'text/csv'};
  var dl={save:async function(o){
    var ext=(o.filename.split('.').pop()||'').toLowerCase();
    var b=o.data instanceof Blob?o.data:new Blob([o.data],{type:types[ext]||'application/octet-stream'});
    var u=URL.createObjectURL(b),a=document.createElement('a');
    a.href=u;a.download=o.filename;document.body.appendChild(a);a.click();
    setTimeout(function(){a.remove();URL.revokeObjectURL(u)},1500);return true}};

  function loadSdk(){
    return new Promise(function(res,rej){
      if(window.supabase)return res();
      var s=document.createElement('script');
      s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
      s.onload=res; s.onerror=rej;
      document.head.appendChild(s);
    });
  }

  async function ensureAuth(){
    if(profile)return profile;
    if(authPromise)return authPromise;
    authPromise=(async function(){
      await loadSdk();
      client=window.supabase.createClient(URL_,KEY);
      var sess=await client.auth.getSession();
      if(!sess.data.session){
        var id=prompt('LTA Connect sync login ID (e.g. ADM-001)');
        if(!id)return null;
        var pw=prompt('Password for '+id.trim().toUpperCase());
        if(!pw)return null;
        var email=id.trim().toLowerCase().replace('-','')+'@lta-connect.school';
        var r=await client.auth.signInWithPassword({email:email,password:pw});
        if(r.error){alert('Sync login failed: '+r.error.message);return null;}
      }
      var u=await client.auth.getUser();
      if(!u.data.user)return null;
      var p=await client.from('profiles').select('*').eq('id',u.data.user.id).single();
      if(p.error){alert('Profile not found: '+p.error.message);return null;}
      profile=p.data;
      return profile;
    })();
    return authPromise;
  }

  var user={
    canEdit:async function(){var p=await ensureAuth();return !!p && p.role==='admin';},
    can:async function(perm){
      var p=await ensureAuth();
      if(!p)return false;
      if(perm==='data.write')return p.role==='admin'||p.role==='teacher';
      return true;
    }
  };

  var db={
    doc:function(path){
      return {
        get:async function(){
          await ensureAuth();
          var r=await client.from('app_docs').select('data').eq('path',path).maybeSingle();
          if(r.error)throw r.error;
          return {exists:!!r.data, data:function(){return r.data?r.data.data:null;}};
        },
        set:async function(data){
          var p=await ensureAuth();
          var r=await client.from('app_docs').upsert({
            path:path, data:data,
            updated_at:new Date().toISOString(),
            updated_by:p?p.id:null
          },{onConflict:'path'});
          if(r.error)throw r.error;
          return true;
        }
      };
    },
    collection:function(name){
      return {
        get:async function(){
          await ensureAuth();
          var r=await client.from('app_docs').select('path,data').like('path',name+'/%');
          if(r.error)throw r.error;
          return {docs:(r.data||[]).map(function(row){
            return {id:row.path.slice(name.length+1), data:function(){return row.data;}};
          })};
        }
      };
    }
  };

  window.__ltaAuth={
    signIn:async function(id,pw){
      await loadSdk();
      if(!client)client=window.supabase.createClient(URL_,KEY);
      await client.auth.signOut();
      profile=null;authPromise=null;
      var email=id.trim().toLowerCase().replace('-','')+'@lta-connect.school';
      var r=await client.auth.signInWithPassword({email:email,password:pw});
      if(r.error)throw r.error;
      var p=await client.from('profiles').select('*').eq('id',r.data.user.id).single();
      if(p.error)throw p.error;
      profile=p.data;
      return profile;
    }
  };

  window.claude={
    __lta:true,
    use:async function(n){
      if(n==='downloads')return dl;
      if(n==='user'){var p=await ensureAuth();return p?user:null;}
      if(n==='db'){
        var p2=await ensureAuth();
        if(!p2||p2.role==='parent')return null;
        return db;
      }
      return null;
    }
  };
})();
