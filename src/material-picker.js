export const materialTypes='.pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp,.txt,.csv,.md';

export function materialTitle(name) {
  const title=String(name||'').trim();
  return !title || /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}(?:\.[\w]+)?$/i.test(title)
    ? 'Study document' : title;
}

export function materialPicker(ai,choose,report,{multiple=false}={}) {
  const root=document.createElement('section');
  root.className='file-drop material-picker';
  root.innerHTML='<div class="material-copy"><h3>Add study material</h3><p>Drop your schoolwork here.</p></div>'+
    '<label class="btn choose-material">Choose '+(multiple?'files':'file')+'<input type="file" name="sourceFile" aria-label="Choose '+(multiple?'files':'file')+'" accept="'+materialTypes+'" '+(multiple?'multiple':'')+'></label>'+
    (multiple?'<p class="material-select-hint">Select several files at once, or add more in another selection.</p>':'')+
    '<p class="material-formats">PDF, Word, slides, images or text · 20 MiB per file</p>'+
    '<p class="material-privacy">'+(ai?(multiple?'Choose de-identified schoolwork. OpenAI receives the prepared text.':'Choosing a file starts AI preparation. Use only de-identified schoolwork. OpenAI receives an excerpt of the text.'):multiple?'Files are saved privately. AI preparation is unavailable for this account.':'AI preparation is unavailable here. Use basic extraction to review terms on this device.')+'</p>'+
    '<details class="material-more"><summary>More ways to add material</summary><label class="btn secondary">Take a photo<input name="sourcePhoto" type="file" aria-label="Take a photo" accept="image/jpeg,image/png,image/webp" capture="environment"></label></details>';
  const submit=source=>{const files=[...source];if(files.length)Promise.resolve().then(()=>choose(files)).catch(e=>report(e.message));};
  root.onchange=e=>{if(e.target.type==='file'){submit(e.target.files);e.target.value='';}};
  root.ondragover=e=>{e.preventDefault();root.classList.add('drag-over');};
  root.ondragleave=()=>root.classList.remove('drag-over');
  root.ondrop=e=>{e.preventDefault();root.classList.remove('drag-over');submit(e.dataTransfer.files);};
  return root;
}
