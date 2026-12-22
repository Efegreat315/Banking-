(() => {
  const cfg = window.ASTERRA_CONFIG || {};
  const configured = cfg.SUPABASE_URL && !cfg.SUPABASE_URL.includes('YOUR-PROJECT') && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes('YOUR_');
  const $ = id => document.getElementById(id);
  let supabase, user, profile, mode = 'login', currency = 'NGN', customers = [], transactions = [];
  const fx = 1500; // illustrative display conversion only; not a live exchange rate
  const money = n => new Intl.NumberFormat(currency === 'NGN' ? 'en-NG' : 'en-US', {style:'currency',currency,maximumFractionDigits:2}).format(Number(n || 0));
  const profileBalance = p => currency === 'USD' ? Number(p?.demo_balance_usd || 0) : Number(p?.demo_balance_ngn || 0);
  const transactionMoney = n => money(currency === 'USD' ? Number(n || 0) / fx : Number(n || 0));
  const safe = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const show = id => $(id)?.classList.remove('hide');
  const hide = id => $(id)?.classList.add('hide');
  function message(id, text, good=false) { if ($(id)) { $(id).textContent=text; $(id).style.color=good?'#08796f':'#a33'; } }
  function setMode(next) { mode=next; $('login-tab').classList.toggle('selected',mode==='login'); $('signup-tab').classList.toggle('selected',mode==='signup'); $('name-wrap').classList.toggle('hide',mode!=='signup'); $('auth-submit').textContent=mode==='login'?'Sign in securely':'Create customer account'; $('password').autocomplete=mode==='login'?'current-password':'new-password'; message('auth-message',''); }
  $('login-tab').onclick=()=>setMode('login'); $('signup-tab').onclick=()=>setMode('signup');
  $('auth-form').onsubmit=async e=>{e.preventDefault(); if(!configured)return message('auth-message','Setup required: add your Supabase URL and public anon key to config.js.'); const email=$('email').value.trim(), password=$('password').value, btn=$('auth-submit'); btn.disabled=true; message('auth-message','Please wait…',true);
    try { if(mode==='signup'){const name=$('full-name').value.trim(); if(!name)throw Error('Enter your full name.'); const {data,error}=await supabase.auth.signUp({email,password,options:{data:{full_name:name}}}); if(error)throw error; if(!data.session){message('auth-message','Account created. Check your email to confirm, then sign in.',true);setMode('login');} else await enter(data.user);} else {const {data,error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;await enter(data.user);} }
    catch(err){message('auth-message',err.message||'Unable to sign in.');} finally{btn.disabled=false;}
  };
  $('signout').onclick=async()=>{await supabase.auth.signOut();location.reload();};
  $('currency').onchange=()=>{currency=$('currency').value; if(profile && profile.role==='admin')renderAdmin(); else loadCustomer();};
  document.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>requestAction(b.dataset.action));
  document.querySelectorAll('#admin-nav button').forEach(b=>b.onclick=()=>showAdminPane(b.dataset.pane));
  $('refresh-customers').onclick=loadAdmin; $('refresh-transactions').onclick=loadAdmin;
  $('customer-search').oninput=renderCustomers; $('transaction-filter').onchange=renderTransactions;
  async function enter(authUser){
    user=authUser; const {data,error}=await supabase.from('profiles').select('*').eq('id',user.id).single(); if(error)throw error; profile=data;
    if(profile.status!=='active')throw Error('This demo account is suspended. Contact the demo administrator.');
    hide('auth-view');show('app-view');$('header-user').textContent=user.email;$('welcome-title').textContent=`Welcome, ${profile.full_name}`;$('account-name').textContent=profile.full_name;$('detail-name').textContent=profile.full_name;$('detail-email').textContent=user.email;$('detail-id').textContent=profile.id.slice(0,8).toUpperCase();$('role-label').textContent=profile.role==='admin'?'Administrator':'Customer';
    if(profile.role==='admin'){currency='USD';$('currency').value='USD';show('admin-nav');hide('customer-pane');show('admin-pane');$('workspace-label').textContent='ADMINISTRATOR WORKSPACE';$('welcome-title').textContent='Platform control centre';$('welcome-subtitle').textContent='Manage customers and simulated activity. Every action is demo-only.';await loadAdmin();}
    else{hide('admin-nav');show('customer-pane');hide('admin-pane');await loadCustomer();}
  }
  async function loadCustomer(){const {data:tx,error}=await supabase.from('transactions').select('*').eq('user_id',user.id).order('created_at',{ascending:false}).limit(20);if(error)return message('action-message',error.message);$('balance').textContent=money(profileBalance(profile));$('account-number').textContent=profile.demo_account_number||'DEMO ACCOUNT';$('customer-transactions').innerHTML=(tx||[]).map(t=>`<div class="activity"><div><b>${safe(t.description||t.type)}</b><small>${new Date(t.created_at).toLocaleString()} · ${safe(t.status)}</small></div><span class="amount">${transactionMoney(t.amount_ngn)}</span></div>`).join('')||'<p class="muted">No demo activity yet.</p>';}
  async function requestAction(type){const amount=Number(prompt(`${type} amount in NGN (demo only):`));if(!Number.isFinite(amount)||amount<=0)return;const description=prompt('Add a short note (optional):')||`${type} request`;const {error}=await supabase.from('transactions').insert({user_id:user.id,type:type.toLowerCase(),amount_ngn:amount,description,status:'pending'});if(error)return message('action-message',error.message);message('action-message',`${type} request saved as a simulated pending item. No money moved.`,true);await loadCustomer();}
  function showAdminPane(p){['overview','customers','transactions','audit'].forEach(x=>$(x==='overview'?'admin-overview':`admin-${x}`).classList.toggle('hide',x!==p));document.querySelectorAll('#admin-nav button').forEach(b=>b.classList.toggle('active',b.dataset.pane===p));}
  async function loadAdmin(){
    const [pr,tx,au]=await Promise.all([
      supabase.from('profiles').select('id,full_name,role,status,demo_balance_ngn,demo_balance_usd,demo_account_number,created_at').order('created_at',{ascending:false}),
      supabase.from('transactions').select('id,user_id,type,amount_ngn,status,description,created_at').order('created_at',{ascending:false}).limit(250),
      supabase.from('audit_logs').select('*').order('created_at',{ascending:false}).limit(100)
    ]);
    const err=pr.error||tx.error||au.error;if(err){message('admin-message',err.message);return;}
    customers=pr.data||[];transactions=tx.data||[];window.asterraAuditRows=au.data||[];renderAdmin();
  }
  function renderAdmin(){
    const clientRows=customers.filter(c=>c.role==='customer');
    $('customer-count').textContent=clientRows.length;$('transaction-count').textContent=transactions.length;$('pending-count').textContent=transactions.filter(t=>t.status==='pending').length;
    $('total-demo-balance').textContent=money(customers.reduce((s,c)=>s+profileBalance(c),0));
    $('active-count').textContent=clientRows.filter(c=>c.status==='active').length;
    renderCustomers();renderTransactions();$('audit-list').innerHTML=(window.asterraAuditRows||[]).map(a=>`<div class="activity"><div><b>${safe(a.action)}</b><small>${new Date(a.created_at).toLocaleString()} · ${safe(a.details||'')}</small></div><span class="status">Logged</span></div>`).join('')||'<p class="muted">No administrator actions recorded yet.</p>';
    showAdminPane('overview');
  }
  function renderCustomers(){const q=($('customer-search')?.value||'').toLowerCase();$('customers-body').innerHTML=customers.filter(c=>c.role==='customer'&&(`${c.full_name} ${c.id} ${c.demo_account_number||''}`).toLowerCase().includes(q)).map(c=>`<tr><td>${safe(c.full_name)}</td><td><code>${safe(c.id.slice(0,8))}</code></td><td>${safe(c.demo_account_number||'—')}</td><td>${money(profileBalance(c))}</td><td><span class="status ${c.status==='active'?'':'warning'}">${safe(c.status)}</span></td><td><button class="outline" data-edit-balance="${c.id}">Edit demo balance</button><button class="outline" data-toggle-status="${c.id}">${c.status==='active'?'Suspend':'Activate'}</button></td></tr>`).join('')||'<tr><td colspan="6">No matching demo customers.</td></tr>';}
  function renderTransactions(){const filter=$('transaction-filter')?.value||'all';const name=id=>customers.find(c=>c.id===id)?.full_name||id.slice(0,8);$('transactions-body').innerHTML=transactions.filter(t=>filter==='all'||t.status===filter).map(t=>`<tr><td>${new Date(t.created_at).toLocaleString()}</td><td>${safe(name(t.user_id))}</td><td>${safe(t.type)}</td><td>${transactionMoney(t.amount_ngn)}</td><td><span class="status ${t.status==='pending'?'warning':''}">${safe(t.status)}</span></td><td>${t.status==='pending'?`<button class="outline" data-tx-status="approved" data-tx-id="${t.id}">Approve</button><button class="outline danger" data-tx-status="rejected" data-tx-id="${t.id}">Reject</button>`:'—'}</td></tr>`).join('')||'<tr><td colspan="6">No transactions in this view.</td></tr>';}
  document.addEventListener('click',async e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.editBalance){const c=customers.find(x=>x.id===b.dataset.editBalance);const val=Number(prompt('Set new demo balance in NGN:',c?.demo_balance_ngn??0));if(!Number.isFinite(val)||val<0)return;const {error}=await supabase.from('profiles').update({demo_balance_ngn:val}).eq('id',b.dataset.editBalance);if(error)return message('admin-message',error.message);await audit('demo_balance_updated',`Customer ${b.dataset.editBalance}; new NGN demo balance ${val}`);await loadAdmin();}
    if(b.dataset.toggleStatus){const c=customers.find(x=>x.id===b.dataset.toggleStatus);const next=c.status==='active'?'suspended':'active';const {error}=await supabase.from('profiles').update({status:next}).eq('id',b.dataset.toggleStatus);if(error)return message('admin-message',error.message);await audit('customer_status_changed',`Customer ${b.dataset.toggleStatus}; status ${next}`);await loadAdmin();}
    if(b.dataset.txStatus){const id=b.dataset.txId,next=b.dataset.txStatus;const {error}=await supabase.from('transactions').update({status:next}).eq('id',id).eq('status','pending');if(error)return message('admin-message',error.message);await audit('demo_transaction_reviewed',`Transaction ${id}; status ${next}. No funds moved.`);await loadAdmin();}
  });
  async function audit(action,details){const {error}=await supabase.from('audit_logs').insert({admin_id:user.id,action,details});if(error)message('admin-message',`Change saved, but audit logging failed: ${error.message}`);}
  async function boot(){if(!configured){message('auth-message','Setup required: add your Supabase URL and public anon key to config.js.');return;}supabase=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});const {data}=await supabase.auth.getSession();if(data.session){try{await enter(data.session.user);}catch(e){message('auth-message',e.message||'Your account profile is not ready.');}}supabase.auth.onAuthStateChange(async(event,session)=>{if(event==='SIGNED_IN'&&session&&!user){try{await enter(session.user);}catch(e){message('auth-message',e.message);}}});}
  boot();
})();