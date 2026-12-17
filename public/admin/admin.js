const $ = (s) => document.querySelector(s);
const loginView = $("#loginView"), dashboardView = $("#dashboardView");
const statuses = ["Pending","Processing","On hold","Available for pickup","Paid","Cancelled"];
let cachedTransfers = [];
async function api(url, options = {}) {
 const response = await fetch(url,{...options,headers:{"Content-Type":"application/json",...(options.headers||{})}});
 const data=await response.json().catch(()=>({})); if(!response.ok)throw new Error(data.error||"Request failed."); return data;
}
function showDashboard(){loginView.classList.add("hidden");dashboardView.classList.remove("hidden");loadTransfers();}
async function checkSession(){try{await api("/api/admin/me");showDashboard();}catch{loginView.classList.remove("hidden");dashboardView.classList.add("hidden");}}
const money=(n,c)=>`${Number(n||0).toFixed(2)} ${c||""}`.trim();
function updatePreviews(){
 const f=$("#addForm"), amount=Number(f.elements.amount.value||0), fee=Number(f.elements.transferFee.value||0), rate=Number(f.elements.exchangeRate.value||0);
 const c=f.elements.currency.value.toUpperCase(), rc=f.elements.receiverCurrency.value.toUpperCase();
 $("#totalPreview").value=amount>=0&&fee>=0?money(amount+fee,c):"";
 $("#receiverPreview").value=amount>0&&rate>0?money(amount*rate,rc):"";
}
$("#addForm").querySelectorAll('input[name="amount"],input[name="transferFee"],input[name="exchangeRate"],input[name="currency"],input[name="receiverCurrency"]').forEach(el=>el.addEventListener("input",updatePreviews));
$("#addForm").elements.transactionDate.value = new Date().toISOString().slice(0,10);
$("#addForm").elements.transactionTime.value = new Date().toTimeString().slice(0,5);
$("#loginForm").addEventListener("submit",async e=>{e.preventDefault();$("#loginError").textContent="";const f=new FormData(e.currentTarget);try{await api("/api/admin/login",{method:"POST",body:JSON.stringify({email:f.get("email"),password:f.get("password")})});e.currentTarget.reset();showDashboard();}catch(err){$("#loginError").textContent=err.message;}});
$("#logout").addEventListener("click",async()=>{try{await api("/api/admin/logout",{method:"POST"});}finally{$("#receiptCard").classList.add("hidden");checkSession();}});
$("#addForm").addEventListener("submit",async e=>{
 e.preventDefault();const f=new FormData(e.currentTarget);const body=Object.fromEntries(f.entries());
 $("#formMessage").textContent="";$("#formMessage").className="";
 try{
  const saved=await api("/api/admin/transfers",{method:"POST",body:JSON.stringify(body)});
  $("#formMessage").textContent="Transfer saved. You can now preview and print its GlobeX receipt.";
  $("#formMessage").className="good";e.currentTarget.reset();
  $("#addForm").elements.transactionDate.value=new Date().toISOString().slice(0,10);
  $("#addForm").elements.transactionTime.value=new Date().toTimeString().slice(0,5);
  updatePreviews();await loadTransfers();const created=cachedTransfers.find(t=>t.id===saved.id);if(created)showReceipt(created);
 }catch(err){$("#formMessage").textContent=err.message;$("#formMessage").className="error";}
});
$("#refresh").addEventListener("click",loadTransfers);
$("#printReceipt").addEventListener("click",()=>window.print());
$("#closeReceipt").addEventListener("click",()=>$("#receiptCard").classList.add("hidden"));
function escapeHtml(v){return String(v??"—").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));}
function showReceipt(t){
 const val=(x)=>escapeHtml(x||"—");
 const send=money(t.amount,t.currency), total=money(t.total_amount ?? (Number(t.amount)+Number(t.transfer_fee||0)),t.currency);
 const get=money(t.receiver_amount ?? (Number(t.amount)*Number(t.exchange_rate||0)),t.receiver_currency);
 const date=t.transaction_date||"—", time=t.transaction_time||"—";
 $("#receipt").innerHTML=`
 <div class="receipt-watermark">SAMPLE · NOT VALID FOR PAYMENT</div>
 <header class="receipt-brand"><div class="receipt-logo">G<span>X</span></div><div><strong>GLOBEX</strong><small>GLOBAL MONEY EXCHANGE & TRANSFER</small></div><em>Money Without Borders.</em></header>
 <h1>Money Transfer Receipt</h1><p class="receipt-thanks">Thank you for using GlobeX.</p>
 <div class="receipt-mtcn"><div><small>MTCN (Money Transfer Control Number)</small><b>${val(t.mtcn)}</b></div><div><span>Transaction Date &amp; Time</span><b class="smallbold">${val(date)} &nbsp; ${val(time)}</b><span>Agent ID</span><b class="smallbold">228287</b></div></div>
 <div class="receipt-two">
 <section><h3>SENDER INFORMATION</h3>${pair("Sender Name",`${t.sender_first_name||""} ${t.sender_last_name||""}`.trim())}${pair("Address",t.sender_address)}${pair("Phone",t.sender_phone)}${pair("ID Type",t.sender_id_type)}${pair("ID Number",t.sender_id_number)}${pair("Purpose of Transfer",t.purpose_of_transfer)}${pair("Sender Country",t.sender_country)}${pair("Payout Option","Cash at agent location")}</section>
 <section><h3>TRANSFER DETAILS</h3>${pair("Amount Sent",send)}${pair("Transfer Fee",money(t.transfer_fee,t.currency))}${pair("Total",total,true)}${pair("Exchange Rate",`1 ${t.currency||"—"} = ${t.exchange_rate||"—"} ${t.receiver_currency||"—"}`)}${pair("Amount Receiver Will Get",get,true)}</section></div>
 <section class="receiver-section"><h3>RECEIVER INFORMATION</h3>${pair("Receiver Name",t.receiver_name)}${pair("Receiver Country",t.receiver_country || t.destination_country)}${pair("Address",t.receiver_address)}${pair("Phone",t.receiver_phone)}${pair("Payout Location","Pickup at any money exchange location")}${pair("Test Question","Your pet name")}${pair("Answer","Sweety")}</section>
 <div class="receipt-footer"><strong>Thank you for choosing GlobeX.</strong><p>Please keep this sample receipt for your assignment records.</p><small>DEMONSTRATION DOCUMENT ONLY · NOT PROOF OF A REAL TRANSFER · NOT VALID FOR PAYMENT OR COLLECTION</small></div>`;
 function pair(label,value,bold=false){return `<div class="receipt-pair ${bold?"strong-pair":""}"><span>${escapeHtml(label)}:</span><b>${val(value)}</b></div>`;}
 $("#receiptCard").classList.remove("hidden");$("#receiptCard").scrollIntoView({behavior:"smooth",block:"start"});
}
async function loadTransfers(){
 try{
  const {transfers}=await api("/api/admin/transfers");cachedTransfers=transfers;const tbody=$("#transferRows");tbody.replaceChildren();
  transfers.forEach(t=>{
   const tr=document.createElement("tr");
   [t.mtcn,`${t.sender_first_name} ${t.sender_last_name||""}`.trim(),t.receiver_name,t.receiver_country || t.destination_country,money(t.amount,t.currency)].forEach(v=>{const td=document.createElement("td");td.textContent=v;tr.append(td);});
   const statusTd=document.createElement("td"),select=document.createElement("select");
   statuses.forEach(s=>{const o=document.createElement("option");o.value=s;o.textContent=s;o.selected=s===t.status;select.append(o);});
   select.addEventListener("change",async()=>{try{await api(`/api/admin/transfers/${t.id}`,{method:"PATCH",body:JSON.stringify({status:select.value})});}catch(e){alert(e.message);loadTransfers();}});
   statusTd.append(select);tr.append(statusTd);
   const actionTd=document.createElement("td"),view=document.createElement("button");view.className="secondary view-slip";view.textContent="View slip";view.addEventListener("click",()=>showReceipt(t));actionTd.append(view);
   const del=document.createElement("button");del.className="delete";del.textContent="Delete";del.addEventListener("click",async()=>{if(!confirm(`Delete transfer ${t.mtcn}? This cannot be undone.`))return;try{await api(`/api/admin/transfers/${t.id}`,{method:"DELETE"});loadTransfers();}catch(e){alert(e.message);}});actionTd.append(del);tr.append(actionTd);tbody.append(tr);
  });
  $("#tableMessage").textContent=transfers.length?`${transfers.length} transfer(s)`:"No transfers have been added yet.";
 }catch(err){$("#tableMessage").textContent=err.message;}
}
checkSession();
