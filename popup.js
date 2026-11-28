const file=document.getElementById('file'), drop=document.getElementById('drop'), nameBox=document.getElementById('fileName'), url=document.getElementById('url'), go=document.getElementById('go');
let chosenFile=null;
function choose(f){if(!f||!f.type.startsWith('image/'))return;chosenFile=f;nameBox.textContent=f.name;go.style.display='inline-block';}
file.addEventListener('change',()=>choose(file.files[0]));
url.addEventListener('input',()=>{go.style.display=url.value.trim()||chosenFile?'inline-block':'none';});
drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('over')});drop.addEventListener('dragleave',()=>drop.classList.remove('over'));drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('over');choose(e.dataTransfer.files[0]);});
document.addEventListener('paste',e=>{const item=[...(e.clipboardData?.items||[])].find(x=>x.type.startsWith('image/'));if(item)choose(item.getAsFile());});
document.getElementById('cancel').addEventListener('click',()=>window.close());
document.getElementById('searchForm').addEventListener('submit',async e=>{
 e.preventDefault();const address=url.value.trim();
 if(address){await browser.tabs.create({url:'https://yandex.com/images/search?rpt=imageview&url='+encodeURIComponent(address)});window.close();return;}
 const image=chosenFile||file.files?.[0];if(!image)return;
 go.disabled=true;go.textContent='Ищу…';
 try{
  const form=new FormData();form.append('upfile',image,image.name||'image');
  const request=JSON.stringify({blocks:[{block:'b-page_type_search-by-image__link'}]});
  const endpoint='https://yandex.com/images/search?rpt=imageview&format=json&request='+encodeURIComponent(request);
  const response=await fetch(endpoint,{method:'POST',body:form,credentials:'include',headers:{'Accept':'application/json'}});
  if(!response.ok)throw new Error('Яндекс ответил HTTP '+response.status);
  const data=await response.json();
  const params=data?.blocks?.find(b=>b.name?.block==='b-page_type_search-by-image__link'||b.block==='b-page_type_search-by-image__link')?.params;
  if(!params)throw new Error('В ответе Яндекса нет блока поиска: '+JSON.stringify(data).slice(0,180));
  // Current Yandex API returns cbirId (not params.url). Build the results URL from that ID.
  let result;
  if(params.cbirId)result='https://yandex.com/images/search?cbir_id='+encodeURIComponent(params.cbirId)+'&rpt=imageview';
  else if(params.url)result=params.url.startsWith('http')?params.url:'https://yandex.com/images/search?'+params.url.replace(/^\?/,'');
  else if(params.originalImageUrl)result='https://yandex.com/images/search?rpt=imageview&url='+encodeURIComponent(params.originalImageUrl);
  else throw new Error('Яндекс не вернул cbirId или ссылку на результаты.');
  await browser.tabs.create({url:result});window.close();
 }catch(err){console.error('Yandex image search failed:',err);go.disabled=false;go.textContent='Искать';alert('Поиск не удался: '+err.message+'\n\nПроверьте разрешение Firefox на yandex.com и попробуйте ещё раз.');}
});
