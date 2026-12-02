const REPO = {owner:'JeffStallard',name:'Digital-Asset-Management',branch:'main'};
const repoUrl = `https://github.com/${REPO.owner}/${REPO.name}`;
const apiRoot = `https://api.github.com/repos/${REPO.owner}/${REPO.name}`;
const rawRoot = `https://raw.githubusercontent.com/${REPO.owner}/${REPO.name}/${REPO.branch}/`;
const TEXT_LIMIT = 200_000;
const $ = s => document.querySelector(s);
const escapeHtml = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalize = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const pathUrl = (base,path) => base + path.split('/').map(encodeURIComponent).join('/');
const sizeLabel = n => n < 1000 ? `${n} B` : n < 1e6 ? `${(n/1000).toFixed(1)} KB` : `${(n/1e6).toFixed(1)} MB`;
const dateLabel = v => v ? new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric'}).format(new Date(v)) : '';
const isTextFile = path => /\.(md|markdown|txt|csv|tsv|json|ya?ml|xml|html?|css|js|mjs|ts|py|svg|ini|toml|rst)$/i.test(path) || /(^|\/)(license|notice|makefile)$/i.test(path);
const isSiteFile = path => /^(docs\/|\.github\/|\.openai\/|\.gitignore$)/.test(path);
const fileType = path => ({md:'Markdown',markdown:'Markdown',csv:'CSV',tsv:'TSV',json:'JSON',pdf:'PDF',docx:'Word',doc:'Word',xlsx:'Excel',xls:'Excel',png:'Image',jpg:'Image',jpeg:'Image',webp:'Image',gif:'Image',svg:'Image',txt:'Text'})[path.split('.').pop().toLowerCase()] || path.split('.').pop().toUpperCase();
const fileSummary = file => {
  if(file.path==='README.md')return 'Repository purpose, project phases, and guidance for managing the work.';
  if(file.path.endsWith('Tasks import.csv'))return 'The task list imported from the spreadsheet. A dated reference, separate from the live issues.';
  if(file.path.endsWith('Overview import.csv'))return 'The original project overview and progress by phase, captured at migration.';
  if(file.path.endsWith('Migration manifest.json'))return 'The mapping between original spreadsheet tasks and their GitHub issues.';
  const text=(file.text||'').replace(/^#+\s*/gm,'').replace(/\s+/g,' ').trim();
  return text.slice(0,210) || `${fileType(file.path)} file in ${file.path.includes('/')?file.path.slice(0,file.path.lastIndexOf('/')):'the repository root'}.`;
};
export function taskDetails(body){return String(body||'').split(/\n## Tracking\b/)[0].replace(/^## Task details\s*/,'').replace(/<!--[^]*?-->/g,'').trim();}
export function parseCsv(text,separator=','){
  const rows=[];let row=[],value='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){value+='"';i++;}else quoted=!quoted;}
    else if(c===separator&&!quoted){row.push(value);value='';}
    else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(value);rows.push(row);row=[];value='';}
    else value+=c;
  }
  if(value||row.length){row.push(value);rows.push(row);}return rows;
}
export function searchTerms(query){return (String(query).match(/"[^"]+"|\S+/g)||[]).map(s=>normalize(s.replace(/^"|"$/g,''))).filter(Boolean);}
const icons={task:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/>',closed:'<circle cx="12" cy="12" r="8.5"/><path d="m8 12 2.8 2.8L16 9"/>',file:'<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M8 12h8M8 16h6"/>'};
const svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`;
const fileName = p => p.split('/').pop();
const titleForFile = p => fileName(p).replace(/\.[^.]+$/,'').replace(/[-_]+/g,' ');
const queryParams = new URLSearchParams(location.search);
const state={kind:['all','tasks','files'].includes(queryParams.get('kind'))?queryParams.get('kind'):'all',query:queryParams.get('q')||'',taskState:['all','open','closed'].includes(queryParams.get('state'))?queryParams.get('state'):'all',types:new Set((queryParams.get('types')||'').split(',').filter(Boolean)),folder:queryParams.get('folder')||'all',sort:['default','name','updated'].includes(queryParams.get('sort'))?queryParams.get('sort'):'default'};
let dataset=null,items=[],lastFocused=null,refreshing=false,partialWarnings=[];

function buildItems(data){
 const tasks=data.tasks.map(t=>({...t,kind:'task',key:`task-${t.number}`,details:taskDetails(t.body),searchText:normalize(`${t.title} ${t.body} ${t.labels.join(' ')}`)}));
 const files=data.files.filter(f=>!isSiteFile(f.path)).map(f=>({...f,kind:'file',key:`file-${f.path}`,title:titleForFile(f.path),type:fileType(f.path),folder:f.path.includes('/')?f.path.slice(0,f.path.lastIndexOf('/')):'Repository root',summary:fileSummary(f),searchText:normalize(`${f.path} ${fileSummary(f)} ${f.text||''}`)}));
 return [...tasks,...files];
}
function applyData(data){dataset=data;items=buildItems(data);renderFilters();render();}
function renderFilters(){
 const tasks=items.filter(x=>x.kind==='task'),files=items.filter(x=>x.kind==='file');
 $('#total-tasks').textContent=tasks.length;$('#open-tasks').textContent=tasks.filter(x=>x.state==='open').length;$('#total-files').textContent=files.length;
 $('#all-count').textContent=items.length;$('#tasks-count').textContent=tasks.length;$('#files-count').textContent=files.length;
 $('#state-all-count').textContent=tasks.length;$('#state-open-count').textContent=tasks.filter(x=>x.state==='open').length;$('#state-closed-count').textContent=tasks.filter(x=>x.state==='closed').length;
 const types=[...new Set(files.map(f=>f.type))].sort();
 $('#file-types').innerHTML=types.map(type=>`<label class="filter-option"><span><input type="checkbox" name="file-type" value="${escapeHtml(type)}" ${state.types.has(type)?'checked':''}> ${escapeHtml(type)}</span><span class="count">${files.filter(f=>f.type===type).length}</span></label>`).join('')||'<p class="coverage">No files yet.</p>';
 const folders=[...new Set(files.map(f=>f.folder))].sort();
 $('#folder').innerHTML='<option value="all">All folders</option>'+folders.map(f=>`<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`).join('');
 $('#folder').value=folders.includes(state.folder)?state.folder:'all';if($('#folder').value!==state.folder)state.folder='all';
}
function highlight(text){
 const terms=searchTerms(state.query).sort((a,b)=>b.length-a.length);if(!terms.length)return escapeHtml(text);
 const escaped=terms.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
 return escapeHtml(text).replace(new RegExp(`(${escaped.map(escapeHtml).join('|')})`,'gi'),'<mark>$1</mark>');
}
function filteredItems(){
 const terms=searchTerms(state.query);
 return items.filter(i=>{
  if(state.kind==='tasks'&&i.kind!=='task'||state.kind==='files'&&i.kind!=='file')return false;
  if(i.kind==='task'&&state.taskState!=='all'&&i.state!==state.taskState)return false;
  if(i.kind==='file'&&state.types.size&&!state.types.has(i.type))return false;
  if(i.kind==='file'&&state.folder!=='all'&&i.folder!==state.folder)return false;
  return terms.every(term=>i.searchText.includes(term));
 }).sort((a,b)=>{
  if(state.sort==='name')return a.title.localeCompare(b.title);
  if(state.sort==='updated')return (Date.parse(b.updatedAt)||0)-(Date.parse(a.updatedAt)||0)||a.title.localeCompare(b.title);
  if(a.kind!==b.kind)return a.kind==='task'?-1:1;
  return a.kind==='task'?a.number-b.number:a.path.localeCompare(b.path);
 });
}
function card(item){
 const task=item.kind==='task',status=task?(item.state==='closed'?'Closed':'Open'):item.type;
 const sub=task?`Issue #${item.number}`:item.folder;
 const summary=task?(item.details||'Open this task to see its tracking details and GitHub discussion.'):item.summary;
 return `<button class="item" data-key="${escapeHtml(item.key)}" aria-label="Preview ${escapeHtml(item.title)}"><span class="item-icon ${task?'task '+(item.state==='closed'?'closed':''):''}">${svg(task?(item.state==='closed'?'closed':'task'):'file')}</span><span class="item-text"><span class="item-top">${task?'PROJECT TASK':'REPOSITORY FILE'}<span aria-hidden="true">/</span>${escapeHtml(sub)}</span><h3>${highlight(item.title)}</h3><p>${highlight(summary)}</p></span><span class="item-side"><span class="pill ${task?item.state:''}">${status}</span><span class="item-date">${task?`Updated ${dateLabel(item.updatedAt)}`:sizeLabel(item.size||0)}</span></span></button>`;
}
function saveLocation(){
 const p=new URLSearchParams();if(state.query)p.set('q',state.query);if(state.kind!=='all')p.set('kind',state.kind);if(state.taskState!=='all')p.set('state',state.taskState);if(state.types.size)p.set('types',[...state.types].join(','));if(state.folder!=='all')p.set('folder',state.folder);if(state.sort!=='default')p.set('sort',state.sort);
 history.replaceState(null,'',location.pathname+(p.size?'?'+p.toString():'')+location.hash);
}
function render(){
 if(!dataset)return;
 $('#search').value=state.query;$('#sort').value=state.sort;$('#folder').value=state.folder;
 document.querySelectorAll('input[name="state"]').forEach(el=>el.checked=el.value===state.taskState);
 document.querySelectorAll('input[name="file-type"]').forEach(el=>el.checked=state.types.has(el.value));
 document.querySelectorAll('.kind').forEach(el=>{const active=el.dataset.kind===state.kind;el.classList.toggle('active',active);el.setAttribute('aria-pressed',active);});
 $('#state-filter').disabled=state.kind==='files';
 const results=filteredItems();$('#results').innerHTML=results.map(card).join('');$('#empty').hidden=results.length>0;
 $('#result-count').textContent=`${results.length} ${results.length===1?'item':'items'}${state.query?` matching “${state.query}”`:''}`;
 $('#coverage').textContent='Search includes issue descriptions and supported text file content. PDF and Office files are searchable by name. Website source files are excluded.'+(partialWarnings.length?' '+partialWarnings.join(' '):'');
 saveLocation();
}
function reset(){state.kind='all';state.query='';state.taskState='all';state.types.clear();state.folder='all';state.sort='default';render();$('#search').focus();}
async function fetchJson(url){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{const response=await fetch(url,{signal:controller.signal,headers:{Accept:'application/vnd.github+json'},credentials:'omit'});if(!response.ok)throw new Error(response.status===403||response.status===429?'GitHub request limit reached':`GitHub returned ${response.status}`);return await response.json();}finally{clearTimeout(timer);}
}
async function readText(file){
 if(!isTextFile(file.path)||file.size>TEXT_LIMIT)return {...file,text:''};
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
 try{const response=await fetch(pathUrl(rawRoot,file.path),{signal:controller.signal,credentials:'omit'});if(!response.ok)throw new Error('File unavailable');return {...file,text:await response.text()};}catch{partialWarnings.push(`Content search is unavailable for ${fileName(file.path)}.`);return {...file,text:''};}finally{clearTimeout(timer);}
}
async function refresh(){
 if(refreshing)return;refreshing=true;$('#refresh').disabled=true;$('#connection').textContent='Refreshing from GitHub…';partialWarnings=[];
 try{
  const [tree,firstIssues]=await Promise.all([fetchJson(`${apiRoot}/git/trees/${REPO.branch}?recursive=1`),fetchJson(`${apiRoot}/issues?state=all&per_page=100&page=1`)]);
  if(tree.truncated)partialWarnings.push('GitHub returned a partial file listing.');
  const issues=[...firstIssues];let page=2,previous=firstIssues;
  while(previous.length===100&&page<=10){previous=await fetchJson(`${apiRoot}/issues?state=all&per_page=100&page=${page++}`);issues.push(...previous);}
  if(previous.length===100)partialWarnings.push('The task listing is limited to the first 1,000 issues and pull requests.');
  const entries=tree.tree.filter(f=>f.type==='blob'&&!isSiteFile(f.path));
  const files=[];
  for(let i=0;i<entries.length;i+=6)files.push(...await Promise.all(entries.slice(i,i+6).map(readText)));
  const data={repository:window.REPOSITORY_SNAPSHOT.repository,capturedAt:new Date().toISOString(),files,tasks:issues.filter(i=>!i.pull_request).map(i=>({number:i.number,title:i.title,body:i.body||'',state:i.state,url:i.html_url,createdAt:i.created_at,updatedAt:i.updated_at,labels:i.labels.map(l=>typeof l==='string'?l:l.name)}))};
  applyData(data);try{sessionStorage.setItem('dam-repository-data',JSON.stringify(data));}catch{}
  $('#connection').textContent=`Live repository data · Refreshed ${new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit'}).format(new Date(data.capturedAt))}`;
 }catch(error){$('#connection').textContent=`Showing saved repository data from ${dateLabel(dataset.capturedAt)}. ${error.name==='AbortError'?'The connection timed out.':error.message+'.'} You can still browse and search.`;}
 finally{refreshing=false;$('#refresh').disabled=false;}
}
function safeLink(href){try{const u=new URL(href,repoUrl+'/blob/main/');return /^https?:$/.test(u.protocol)?u.href:'#';}catch{return '#';}}
function inlineMarkdown(text){return escapeHtml(text).replace(/\[([^\]]+)\]\(([^\s)]+)\)/g,(_,label,url)=>`<a href="${escapeHtml(safeLink(url.replaceAll('&amp;','&')))}" target="_blank" rel="noopener noreferrer">${label}</a>`).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');}
function markdown(text){
 const lines=String(text).split(/\r?\n/);let output='',paragraph=[],list=false,code=null,language='';
 const flush=()=>{if(paragraph.length){output+=`<p>${inlineMarkdown(paragraph.join(' '))}</p>`;paragraph=[];}if(list){output+='</ul>';list=false;}};
 for(const line of lines){
  if(/^```/.test(line)){flush();if(code!==null){const source=escapeHtml(code.join('\n'));output+=language==='mermaid'?`<figure class="diagram"><div class="diagram-canvas" role="img" aria-label="Mermaid diagram"></div><details class="diagram-source"><summary>Diagram source</summary><pre><code>${source}</code></pre></details></figure>`:`<pre><code>${source}</code></pre>`;code=null;}else{code=[];language=line.slice(3).trim().toLowerCase();}continue;}
  if(code!==null){code.push(line);continue;}
  const heading=line.match(/^(#{1,6})\s+(.+)/);if(heading){flush();const level=Math.min(4,heading[1].length+1);output+=`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`;continue;}
  if(/^\s*[-*]\s+/.test(line)){if(paragraph.length){output+=`<p>${inlineMarkdown(paragraph.join(' '))}</p>`;paragraph=[];}if(!list){output+='<ul>';list=true;}output+=`<li>${inlineMarkdown(line.replace(/^\s*[-*]\s+/,''))}</li>`;continue;}
  if(!line.trim()){flush();continue;}if(list){output+='</ul>';list=false;}paragraph.push(line);
 }
 flush();if(code!==null)output+=`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`;return output;
}
let mermaidLibrary,diagramSequence=0;
async function renderDiagrams(container){
 const figures=[...container.querySelectorAll('.diagram')];if(!figures.length)return;
 try{
  mermaidLibrary??=import('https://cdn.jsdelivr.net/npm/mermaid@11.12.2/dist/mermaid.esm.min.mjs').then(({default:mermaid})=>{mermaid.initialize({startOnLoad:false,securityLevel:'strict',suppressErrorRendering:true,fontFamily:'Calibri, Segoe UI, Arial, sans-serif',theme:'neutral',flowchart:{htmlLabels:false,useMaxWidth:false}});return mermaid;}).catch(error=>{mermaidLibrary=null;throw error;});
  const mermaid=await mermaidLibrary;
  for(const figure of figures){
   if(!figure.isConnected)return;
   const canvas=figure.querySelector('.diagram-canvas'),source=figure.querySelector('code').textContent;
   try{const {svg}=await mermaid.render(`repository-diagram-${++diagramSequence}`,source);if(figure.isConnected){canvas.innerHTML=svg;canvas.classList.add('diagram-fit');const controls=document.createElement('div');controls.className='diagram-controls';const button=document.createElement('button');button.type='button';button.className='secondary-button';button.textContent='Enlarge diagram';button.setAttribute('aria-pressed','false');button.addEventListener('click',()=>{const fit=canvas.classList.toggle('diagram-fit');button.textContent=fit?'Enlarge diagram':'Fit diagram';button.setAttribute('aria-pressed',String(!fit));});controls.append(button);figure.insertBefore(controls,canvas);}}
   catch{canvas.textContent='This diagram could not be rendered. View its source below or open it on GitHub.';figure.querySelector('details').open=true;}
  }
 }catch{for(const figure of figures){figure.querySelector('.diagram-canvas').textContent='Diagram rendering is unavailable. View its source below or open it on GitHub.';figure.querySelector('details').open=true;}}
}
function csvPreview(text,separator){
 const rows=parseCsv(text,separator),limit=101,columns=Math.min(12,Math.max(...rows.map(r=>r.length),0));
 if(!rows.length)return '<p>This file is empty.</p>';
 return `<div class="table-scroll"><table><thead><tr>${Array.from({length:columns},(_,i)=>`<th scope="col">${escapeHtml(rows[0][i]||'')}</th>`).join('')}</tr></thead><tbody>${rows.slice(1,limit).map(row=>`<tr>${Array.from({length:columns},(_,i)=>`<td>${escapeHtml(row[i]||'')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${rows.length>limit||columns<Math.max(...rows.map(r=>r.length))?'<p class="preview-notice">Preview limited to 100 data rows and 12 columns. Open the raw file for the complete content.</p>':''}`;
}
async function openPreview(item){
 lastFocused=document.activeElement;
 $('#preview-kind').textContent=item.kind==='task'?'PROJECT TASK':'REPOSITORY FILE';$('#preview-title').textContent=item.title;
 $('#download-file').hidden=item.kind==='task';$('#preview-body').innerHTML='';
 if(item.kind==='task'){
  $('#preview-meta').textContent=`Issue #${item.number} · ${item.state==='closed'?'Closed':'Open'} · Updated ${dateLabel(item.updatedAt)}`;
  $('#preview-path').textContent=`${REPO.owner} / ${REPO.name}`;
  $('#preview-body').innerHTML=item.details?markdown(item.details):'<p>This task has no additional description. Open it on GitHub to view its tracking information or add details.</p>';
  $('#github-item').href=item.url;$('#preview-footer-note').textContent='Edit details and join the discussion on GitHub.';
 }else{
  $('#preview-meta').textContent=`${item.type} · ${sizeLabel(item.size||0)}`;$('#preview-path').textContent=item.path;
  $('#github-item').href=pathUrl(repoUrl+'/blob/main/',item.path);$('#download-file').href=pathUrl(rawRoot,item.path);
  $('#preview-footer-note').textContent='Preview of the repository file.';
  const type=item.type,text=item.text||'';
  if(type==='Image'){$('#preview-body').innerHTML=`<img src="${escapeHtml(pathUrl(rawRoot,item.path))}" alt="${escapeHtml(item.title)}">`;}
  else if(type==='PDF'){$('#preview-body').innerHTML=`<iframe title="PDF preview of ${escapeHtml(item.title)}" src="${escapeHtml(pathUrl(rawRoot,item.path))}"></iframe><p class="preview-notice">If the PDF does not display, use Open raw file.</p>`;}
  else if(text){
   if(type==='Markdown')$('#preview-body').innerHTML=markdown(text);
   else if(type==='CSV'||type==='TSV')$('#preview-body').innerHTML=csvPreview(text,type==='TSV'?'\t':',');
   else{let formatted=text;if(type==='JSON'){try{formatted=JSON.stringify(JSON.parse(text),null,2);}catch{}}$('#preview-body').innerHTML=`<pre><code>${escapeHtml(formatted)}</code></pre>`;}
  }else $('#preview-body').innerHTML=`<p class="preview-notice">An in-browser preview is not available for this file. Open it on GitHub or use Open raw file to view or download it.</p>`;
 }
 $('#preview').showModal();$('#preview').scrollTop=0;$('#close-preview').focus();
 await renderDiagrams($('#preview-body'));
}
$('#search').addEventListener('input',event=>{state.query=event.target.value;render();});
document.querySelectorAll('.kind').forEach(button=>button.addEventListener('click',()=>{state.kind=button.dataset.kind;render();}));
document.querySelectorAll('input[name="state"]').forEach(input=>input.addEventListener('change',()=>{state.taskState=input.value;if(input.value!=='all')state.kind='tasks';render();}));
$('#file-types').addEventListener('change',event=>{if(event.target.name!=='file-type')return;if(event.target.checked)state.types.add(event.target.value);else state.types.delete(event.target.value);state.kind='files';render();});
$('#folder').addEventListener('change',event=>{state.folder=event.target.value;if(state.folder!=='all')state.kind='files';render();});
$('#sort').addEventListener('change',event=>{state.sort=event.target.value;render();});
$('#reset').addEventListener('click',reset);$('#empty-reset').addEventListener('click',reset);$('#refresh').addEventListener('click',refresh);
$('#toggle-filters').addEventListener('click',()=>{const expanded=$('.filters').classList.toggle('filters-open');$('#toggle-filters').setAttribute('aria-expanded',expanded);$('#toggle-filters').textContent=expanded?'Hide filters':'Show filters';});
$('#results').addEventListener('click',event=>{const button=event.target.closest('[data-key]');if(button)openPreview(items.find(i=>i.key===button.dataset.key));});
$('#close-preview').addEventListener('click',()=>$('#preview').close());$('#preview').addEventListener('close',()=>lastFocused?.focus());
$('#preview').addEventListener('click',event=>{if(event.target!==$('#preview'))return;const r=event.target.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)event.target.close();});
document.addEventListener('keydown',event=>{if(event.key==='/'&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)&&!$('#preview').open){event.preventDefault();$('#search').focus();}});
let initial=window.REPOSITORY_SNAPSHOT;
try{const cache=JSON.parse(sessionStorage.getItem('dam-repository-data'));if(cache?.repository?.owner===REPO.owner&&cache?.repository?.name===REPO.name&&Array.isArray(cache.files)&&Array.isArray(cache.tasks)&&cache.capturedAt>initial.capturedAt)initial=cache;}catch{}
applyData(initial);$('#connection').textContent=`Saved repository data · ${dateLabel(initial.capturedAt)}`;refresh();
