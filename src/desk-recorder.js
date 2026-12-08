// Convert a bounded browser recording to the single audio format accepted by the Edge Function.
export async function recordingPayload(blob){
  if(!blob?.size||blob.size>6*1024*1024)throw Error('Choose a recording of up to 30 seconds and 6 MB.');
  const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
  const ctx=new Context();
  let buffer;
  try{buffer=await ctx.decodeAudioData(await blob.arrayBuffer());}finally{await ctx.close();}
  if(buffer.duration<0.1||buffer.duration>30.25)throw Error('Record between a moment and 30 seconds.');
  const count=Math.min(480000,Math.floor(buffer.duration*16000));
  const offline=new OfflineAudioContext(1,count,16000);
  const node=offline.createBufferSource();node.buffer=buffer;node.connect(offline.destination);node.start();
  const samples=(await offline.startRendering()).getChannelData(0);
  const bytes=new Uint8Array(44+2*count),view=new DataView(bytes.buffer);
  for(const [at,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])for(let i=0;i<s.length;i++)bytes[at+i]=s.charCodeAt(i);
  for(const [at,n] of [[4,bytes.length-8],[16,16],[24,16000],[28,32000],[40,count*2]])view.setUint32(at,n,true);
  for(const [at,n] of [[20,1],[22,1],[32,2],[34,16]])view.setUint16(at,n,true);
  for(let i=0;i<count;i++)view.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,samples[i]))*(samples[i]<0?32768:32767)),true);
  if(!samples.some(value=>Math.abs(value)>=1/32768))throw Error('This recording contains silence. Check the selected microphone and record again.');
  let raw='';for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(raw);
}

export async function startRecording(finished,valid){
  if(!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder)throw Error('Microphone recording is unavailable here. Type your explanation or choose an existing recording.');
  const stream=await navigator.mediaDevices.getUserMedia({audio:true});
  const release=()=>stream.getTracks().forEach(track=>track.stop());
  if(!valid()){release();return;}
  let recorder;
  try{recorder=new MediaRecorder(stream);}catch(error){release();throw error;}
  let chunks=[],discarded=false,timer;
  function stop(discard=false){
    discarded=discarded||discard;clearTimeout(timer);
    if(recorder.state!=='inactive')recorder.stop();
    release();
  }
  recorder.ondataavailable=e=>{if(!discarded&&e.data.size)chunks.push(e.data);};
  recorder.onerror=()=>{stop(true);if(valid())finished(null);};
  recorder.onstop=()=>{clearTimeout(timer);release();if(valid()&&!discarded)finished(new Blob(chunks,{type:recorder.mimeType}));chunks=[];};
  try{recorder.start();timer=setTimeout(()=>stop(),29500);}catch(error){release();throw error;}
  return {stop};
}
