'use strict';
const $=s=>document.querySelector(s);
const escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul'}).format(new Date());
const prefix='devran.proforma.v1.';
const row=()=>({name:'',quantity:'1',unit:'Adet',price:'',vat:'20'});
function records(){return Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>JSON.parse(localStorage.getItem(k))).sort((a,b)=>b.time-a.time)}
function blank(previous,all){let num=1;while(all.some(x=>x.no==='PF-'+date.slice(0,4)+'-'+String(num).padStart(4,'0')))num++;
return {id:crypto.randomUUID(),no:'PF-'+date.slice(0,4)+'-'+String(num).padStart(4,'0'),date,currency:'TRY',mode:'KDV hariç',sellerName:previous?.sellerName??'Devran Mali Müşavirlik',sellerLogo:previous?.sellerLogo,sellerTax:previous?.sellerTax??'',sellerOffice:previous?.sellerOffice??'',sellerAddress:previous?.sellerAddress??'',buyerName:'',buyerTax:'',buyerOffice:'',buyerAddress:'',items:[row()],notes:''}}
let all=[];try{all=records()}catch{}
let doc=all[0]||blank(null,[]);
function save(){doc.time=Date.now();try{localStorage.setItem(prefix+doc.id,JSON.stringify(doc));$('#status').textContent='Bu tarayıcıya kaydedildi'}catch{$('#status').textContent='Bu tarayıcıya kayıt yapılamadı'}}
function field(k,label,opts={}){const val=escapeHtml(doc[k]);const el=opts.values?'<select data-key="'+k+'">'+opts.values.map(v=>'<option '+(v===doc[k]?'selected':'')+'>'+v+'</option>').join('')+'</select>':'<input data-key="'+k+'" type="'+(opts.type||'text')+'" value="'+val+'" placeholder="'+(opts.placeholder||'')+'">';return '<label class="'+(opts.wide?'wide':'')+'">'+label+el+'</label>'}
function partyFields(p){return field(p+'Name','Ad soyad / Firma unvanı',{wide:true,placeholder:'Firma veya kişi adı'})+field(p+'Tax','VKN / TCKN')+field(p+'Office','Vergi dairesi')+field(p+'Address','Adres',{wide:true})}
function drawLines(){$('#lines').innerHTML=doc.items.map((r,i)=>{const input=(k,t,numeric=false)=>'<label>'+t+'<input data-row="'+i+'" data-prop="'+k+'" '+(numeric?'inputmode="decimal"':'')+' value="'+escapeHtml(r[k])+'"></label>';return '<div class="item"><div class="linehead">'+input('name','Ürün / hizmet açıklaması')+'<button data-remove="'+i+'" aria-label="Kalemi sil">Sil</button></div><div class="numbers">'+input('quantity','Miktar',true)+input('unit','Birim')+input('price','Birim fiyat',true)+input('vat','KDV (%)',true)+'</div></div>'}).join('')}
function editor(){$('#document').innerHTML=field('no','Proforma no')+field('date','Düzenleme tarihi',{type:'date'})+field('currency','Para birimi',{values:['TRY','USD','EUR','GBP']})+field('mode','Birim fiyat girişi',{values:['KDV hariç','KDV dahil']});$('#seller .grid').innerHTML=partyFields('seller')+logoControls();$('#buyer').innerHTML=partyFields('buyer');$('#notes').value=doc.notes;drawLines();preview()}
function number(v){const s=String(v).trim();return /^\d+(,\d+)?$/.test(s)?Number(s.replace(',','.')):/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)?Number(s.replaceAll('.','').replace(',','.')):/^\d+\.\d+$/.test(s)?Number(s):NaN}
const round=v=>Math.round((v+Number.EPSILON)*100);
function amount(r){const qty=number(r.quantity),price=number(r.price||0),rate=number(r.vat||0);if(![qty,price,rate].every(Number.isFinite)||rate>100)return null;
const base=round(qty*price);if(doc.mode==='KDV dahil'){const net=Math.round(base/(1+rate/100));return {net,tax:base-net}}return {net:base,tax:Math.round(base*rate/100)}}
const money=c=>new Intl.NumberFormat('tr-TR',{style:'currency',currency:doc.currency}).format(c/100);
function logoControls(){
  return '<div class="wide"><label>Firma logosu (isteğe bağlı)<input id="seller-logo" type="file" accept="image/png,image/jpeg,image/webp"></label><small>PNG, JPG veya WebP</small> <button type="button" id="clear-logo">Logoyu kaldır</button><span id="logo-message" role="status"></span></div>';
}

let logoRequest=0;
document.addEventListener('change',async event=>{
  const input=event.target;
  if(input.id!=='seller-logo'||!input.files.length)return;
  const target=doc;
  const request=++logoRequest;
  const file=input.files[0];
  const url=URL.createObjectURL(file);
  try{
    if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw new Error();
    const image=new Image();
    image.src=url;
    await image.decode();
    if(doc!==target||request!==logoRequest)return;
    const scale=Math.min(1,600/image.naturalWidth,360/image.naturalHeight);
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    doc.sellerLogo=canvas.toDataURL('image/webp',0.9);
    preview();save();
    $('#logo-message').textContent=' Firma logosu eklendi.';
  }catch{
    if(doc===target&&request===logoRequest)$('#logo-message').textContent=' Görsel açılamadı. PNG, JPG veya WebP seçin.';
  }finally{URL.revokeObjectURL(url);input.value=''}
});
document.addEventListener('click',event=>{
  if(event.target.id!=='clear-logo')return;
  logoRequest++;
  doc.sellerLogo='';
  preview();save();
  $('#logo-message').textContent=' Firma logosu kaldırıldı.';
});

function party(p,title){const detail=[doc[p+'Address'],doc[p+'Office']&&doc[p+'Office']+' VD',doc[p+'Tax']&&'VKN / TCKN '+doc[p+'Tax']].filter(Boolean).join('\n');return '<div class="party"><div class="tag">'+title+'</div>'+(p==='seller'&&doc.sellerLogo?'<img src="'+escapeHtml(doc.sellerLogo)+'" alt="Düzenleyen firma logosu" style="display:block;max-width:min(100%,36mm);max-height:16mm;margin:6px 0;object-fit:contain">':'')+'<b>'+escapeHtml(doc[p+'Name']||'—')+'</b><span>'+escapeHtml(detail)+'</span></div>'}
const footerStyle=document.createElement('style');
footerStyle.textContent='.paper{display:flex;flex-direction:column}.devran-footer{margin-top:auto;break-inside:avoid}@media print{.paper{display:block;position:relative;min-height:268mm;box-sizing:border-box;padding-bottom:28mm}.devran-footer{position:absolute;left:0;right:0;bottom:0}}';
document.head.append(footerStyle);
function preview(){let net=0,tax=0,bad=false;const rows=doc.items.map(r=>{const a=amount(r);if(a){net+=a.net;tax+=a.tax}else bad=true;return '<tr>'+[escapeHtml(r.name||'—'),escapeHtml(r.quantity+' '+r.unit),Number.isFinite(number(r.price||0))?money(round(number(r.price||0))):'—',escapeHtml('%'+(r.vat||0)),a?money(a.net):'—'].map(t=>'<td>'+t+'</td>').join('')+'</tr>'}).join('');
$('#paper').innerHTML='<div class="docHead"><div><h2>Proforma Fatura</h2><div class="meta">'+escapeHtml(doc.no)+' &nbsp; · &nbsp; '+escapeHtml(doc.date.split('-').reverse().join('.'))+'</div></div>'+'</div><div class="parties">'+party('seller','DÜZENLEYEN')+party('buyer','ALICI')+'</div><table><thead><tr><th>Açıklama</th><th>Miktar</th><th>Birim fiyat¹</th><th>KDV</th><th>Net tutar</th></tr></thead><tbody>'+rows+'</tbody></table><small>¹ '+escapeHtml(doc.mode)+'</small><div class="totals">'+[['Ara toplam',net],['Toplam KDV',tax],['Genel toplam',net+tax]].map(([label,value],i)=>'<div class="'+(i===2?'total':'')+'"><span>'+label+'</span><b>'+(bad?'—':money(value))+'</b></div>').join('')+'</div>'+(bad?'<p>Miktar, fiyat ve KDV alanlarını kontrol edin.</p>':'')+(doc.notes?'<b>Teklif koşulları</b><p class="note">'+escapeHtml(doc.notes)+'</p>':'')+'<footer class="foot devran-footer"><div>Bu belge teklif amacıyla hazırlanmıştır.</div><div style="display:flex;align-items:center;gap:3mm;margin-top:3mm"><span>Bu uygulama <strong>Devran Mali Müşavirlik</strong> tarafından geliştirilmiştir.</span></div></footer>'}
document.addEventListener('input',e=>{const t=e.target;if(t.dataset.key)doc[t.dataset.key]=t.value;else if(t.dataset.prop)doc.items[Number(t.dataset.row)][t.dataset.prop]=t.value;else if(t.id==='notes')doc.notes=t.value;else return;preview();save()});
$('#add').onclick=()=>{doc.items.push(row());drawLines();preview();save();$('#lines .item:last-child input').focus()};
$('#lines').onclick=e=>{if(e.target.dataset.remove!==undefined){doc.items.splice(Number(e.target.dataset.remove),1);drawLines();preview();save()}};
$('#fresh').onclick=()=>{save();let saved=[];try{saved=records()}catch{}doc=blank(doc,saved);editor();save();window.scrollTo(0,0)};
function validForOutput(){const missing=!doc.sellerName.trim()||!doc.buyerName.trim()||!doc.no.trim()||!doc.date||!doc.items.length||doc.items.some(r=>!r.name.trim()||!amount(r)||!r.price.trim()||number(r.quantity)<=0);if(missing){alert('Firma ve müşteri adını, belge no ve tarihini doldurun. Her kalem için açıklama, pozitif miktar ve geçerli fiyat girin.');return false}return true}
$('#archive').onclick=()=>{let docs=[];try{docs=records()}catch{}$('#list').replaceChildren();for(const d of docs){let box=document.createElement('div'),name=document.createElement('span'),open=document.createElement('button');box.className='saved';name.textContent=d.no+' · '+(d.buyerName||'İsimsiz müşteri');open.textContent='Aç';open.onclick=()=>{doc=d;editor();$('#library').close();save()};box.append(name,open);$('#list').append(box)}if(!docs.length)$('#list').textContent='Henüz kayıtlı belge yok.';$('#library').showModal()};
$('#close').onclick=()=>$('#library').close();editor();$('#status').textContent=all.length?'Bu tarayıcıya kaydedildi':'Taslak bu tarayıcıya otomatik kaydedilir';

let pendingPDF=null;
function toStreamlit(type, extra={}){
  parent.postMessage({isStreamlitMessage:true,type,...extra},'*');
}
let printTab=null;
let outputMode='pdf';
let previous=null;
function showOutput(file){
  const link=document.createElement('a');
  link.href=file.url;
  if(outputMode==='pdf'){
    link.download=file.name;link.textContent='PDF dosyasını indir';
    $('#pdf-state').replaceChildren(link);link.click();return;
  }
  link.target='_blank';link.rel='noopener';link.textContent='Yazdırılacak PDF’yi aç';
  $('#pdf-state').replaceChildren(link);
  if(!printTab||printTab.closed){link.click();return}
  const out=printTab.document;
  const frame=out.createElement('iframe');
  frame.title=file.name;frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0';
  frame.onload=()=>{try{frame.contentWindow.focus();frame.contentWindow.print()}catch{}};
  frame.src=file.url;out.body.replaceChildren(frame);
}
let requestKey='';
function requestOutput(mode){
  if(!validForOutput()||pendingPDF)return;
  outputMode=mode;
  if(mode==='print'){
    printTab=window.open('','_blank');
    if(printTab){printTab.document.title='Proforma '+doc.no;printTab.document.body.textContent='Yazdırma belgesi hazırlanıyor…'}
  }
  requestKey=JSON.stringify(doc,(key,value)=>key==='time'?undefined:value);
  if(previous?.key===requestKey){showOutput(previous);return}
  pendingPDF=crypto.randomUUID();
  $('#print').disabled=true;
  $('#pdf').disabled=true;
  $('#pdf-state').textContent='PDF hazırlanıyor…';
  const items=doc.items.map(r=>{
    const a=amount(r);
    return {description:r.name,quantity:r.quantity+' '+r.unit,price:money(round(number(r.price))),vat:'%'+(r.vat||0),net:money(a.net)};
  });
  const now=new Date();
  const printStamp=now.toLocaleDateString('tr-TR',{day:'2-digit',month:'2-digit',year:'numeric'})+' '+now.toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});
  const payload={...doc,printStamp,items,totals:[...document.querySelectorAll('.totals b')].map(el=>el.textContent)};
  toStreamlit('streamlit:setComponentValue',{value:{id:pendingPDF,document:payload},dataType:'json'});
};
$('#pdf').onclick=()=>requestOutput('pdf');
$('#print').onclick=()=>requestOutput('print');
window.addEventListener('message',e=>{
  if(e.source!==parent||e.data?.type!=='streamlit:render')return;
  syncFrameHeight();
  const result=e.data.args?.result;
  if(!result||!pendingPDF||result.id!==pendingPDF)return;
  pendingPDF=null;
  $('#pdf').disabled=false;$('#print').disabled=false;
  const status=$('#pdf-state');
  if(result.error){status.textContent=result.error;if(outputMode==='print'&&printTab&&!printTab.closed)printTab.close();return}
  const bytes=Uint8Array.from(atob(result.pdf),c=>c.charCodeAt(0));
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
  if(previous)URL.revokeObjectURL(previous.url);
  previous={url,name:result.name,key:requestKey};
  showOutput(previous);
});
toStreamlit('streamlit:componentReady',{apiVersion:1});
syncFrameHeight();

function syncFrameHeight(){
  toStreamlit('streamlit:setFrameHeight', {height: Math.ceil(document.body.getBoundingClientRect().height)});
}
new ResizeObserver(syncFrameHeight).observe(document.body);
