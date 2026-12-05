import { useEffect, useRef, useState } from 'react';
import { Film, ImagePlus, Upload, Video, WandSparkles, Download, X, Info } from 'lucide-react';

type Mode = 'text' | 'image' | 'edit';
export default function VideoStudio({ notify }: { notify: (message: string) => void }) {
  const [mode,setMode]=useState<Mode>('text');
  const [prompt,setPrompt]=useState('');
  const [format,setFormat]=useState('9:16');
  const [duration,setDuration]=useState('15');
  const [file,setFile]=useState<File|null>(null);
  const [preview,setPreview]=useState('');
  const inputRef=useRef<HTMLInputElement>(null);
  useEffect(()=>{if(!file){setPreview('');return}const url=URL.createObjectURL(file);setPreview(url);return()=>URL.revokeObjectURL(url)},[file]);
  function chooseFile(e:React.ChangeEvent<HTMLInputElement>){const next=e.target.files?.[0];if(!next)return;if(!next.type.startsWith('video/')&&!next.type.startsWith('image/')){notify('Choose a video or image file.');return}setFile(next)}
  return <div style={{display:'grid',gridTemplateColumns:'minmax(0,1fr) minmax(280px,.9fr)',gap:16}}>
    <section className="panel block" style={{padding:20}}>
      <div className="block-head"><div><h3>AI Video Studio</h3><p>Create UGC ads, product clips and social videos.</p></div><span className="tag">VIDEO BETA</span></div>
      <div style={{display:'flex',gap:8,flexWrap:'wrap',margin:'18px 0'}}>
        {([['text','Text to video'],['image','Image to video'],['edit','Upload & preview']] as [Mode,string][]).map(([id,label])=><button key={id} className={mode===id?'primary':'secondary'} onClick={()=>{setMode(id);setFile(null)}}>{label}</button>)}
      </div>
      {mode!=='edit'&&<label style={{display:'block',fontSize:11,marginBottom:15}}>VIDEO PROMPT<textarea rows={5} value={prompt} onChange={e=>setPrompt(e.target.value)} placeholder={mode==='text'?'Describe the scene, product, presenter, camera movement and visual style…':'Describe how the uploaded product image should move and appear in the video.'} style={{display:'block',width:'100%',marginTop:8,padding:12,borderRadius:9,border:'1px solid #343b4d',background:'#0c101a',color:'white',resize:'vertical'}}/></label>}
      {mode!=='text'&&<div onClick={()=>inputRef.current?.click()} style={{border:'1px dashed #5a5278',borderRadius:12,padding:20,textAlign:'center',cursor:'pointer',marginBottom:15,background:'#171528'}}><input ref={inputRef} type="file" accept={mode==='image'?'image/*':'video/*'} onChange={chooseFile} hidden/><Upload size={23}/><p style={{margin:'8px 0 4px'}}>{file?file.name:'Choose a '+(mode==='image'?'product image':'video')+' from your device'}</p><small style={{color:'#9da3b7'}}>Your file is previewed locally in this browser.</small></div>}
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
        <label style={{fontSize:11}}>ASPECT RATIO<select value={format} onChange={e=>setFormat(e.target.value)} style={{display:'block',width:'100%',marginTop:7,padding:10,borderRadius:8,background:'#0c101a',color:'white',border:'1px solid #343b4d'}}><option>9:16</option><option>1:1</option><option>16:9</option></select></label>
        <label style={{fontSize:11}}>CLIP LENGTH<select value={duration} onChange={e=>setDuration(e.target.value)} style={{display:'block',width:'100%',marginTop:7,padding:10,borderRadius:8,background:'#0c101a',color:'white',border:'1px solid #343b4d'}}><option value="5">5 seconds</option><option value="10">10 seconds</option><option value="15">15 seconds</option><option value="30">30 seconds</option></select></label>
      </div>
      <button className="primary wide" style={{width:'100%',marginTop:18}} onClick={()=>notify('Video generation is not connected yet. Add an AI video provider and server-side API key to enable paid generation.')}><WandSparkles size={16}/> Generate video <span>Pay-as-you-go</span></button>
      <p style={{fontSize:10,color:'#9299ad',lineHeight:1.6,marginTop:12}}><Info size={13} style={{verticalAlign:'middle',marginRight:5}}/>Generation is intentionally disabled until a provider, usage limits and billing controls are configured. No charge will be made.</p>
    </section>
    <section className="panel block" style={{padding:20}}>
      <div className="block-head"><div><h3>Preview</h3><p>Check your source media before generation.</p></div><Video size={19}/></div>
      {preview&&file?.type.startsWith('video/')?<video src={preview} controls playsInline style={{width:'100%',maxHeight:430,borderRadius:12,background:'#05060b',objectFit:'contain'}}/>:preview&&file?.type.startsWith('image/')?<img src={preview} alt="Selected product" style={{width:'100%',maxHeight:430,objectFit:'contain',borderRadius:12,background:'#05060b'}}/>:<div style={{minHeight:320,display:'grid',placeItems:'center',textAlign:'center',padding:24,border:'1px dashed #34394e',borderRadius:12,background:'#0c101a'}}><div><div className="glow" style={{margin:'0 auto 14px'}}><Film size={26}/></div><b>Your video preview will appear here</b><p style={{fontSize:11,color:'#9299ad',lineHeight:1.6}}>Upload a source file or prepare a text prompt to begin.</p></div></div>}
      {file&&<div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,marginTop:12}}><small style={{color:'#aab1c3',overflowWrap:'anywhere'}}>{file.name} · {(file.size/1024/1024).toFixed(1)} MB</small><button className="secondary" onClick={()=>setFile(null)}><X size={14}/> Remove</button></div>}
      <div style={{display:'flex',justifyContent:'space-between',fontSize:10,color:'#9da3b7',marginTop:16}}><span>Format: {format}</span><span>Target length: {duration}s</span></div>
    </section>
  </div>;
}
