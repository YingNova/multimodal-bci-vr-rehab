'use strict';
const bands=['delta','theta','alpha','smr','beta'];
const extra=['erd','accuracy','attention','relaxation'];
const check=(condition,message)=>{if(!condition)throw Error(message)};
function header(buffer,total) {
  const raw=new Uint8Array(buffer), decoder=new TextDecoder('windows-1252');
  const str=(offset,width)=>decoder.decode(raw.subarray(offset,offset+width)).replace(/\0/g,'').trim();
  const num=(offset,width=8)=>Number(str(offset,width)||NaN);
  const bdf=raw[0]===255||/BDF|24BIT/i.test(str(192,44));
  check(bdf||str(0,8)==='0','无法识别 EDF/BDF 版本。');
  const size=bdf?3:2, ns=num(252,4), start=num(184),duration=num(244), declared=num(236);
  check(Number.isInteger(ns)&&ns>=1&&ns<=4096&&Number.isInteger(start)&&start>=256+256*ns&&start<=total&&duration>0&&Number.isFinite(duration),'文件头不完整，请确认文件已导出完毕。');
  // Signals are grouped by field. Every signal, even an annotation, occupies payload bytes.
  let stride=0;
  const channels=[];
  for(let i=0;i<ns;i++){
    const read=k=>num(256+k*ns+i*8);
    const label=str(256+i*16,16),unit=str(256+96*ns+8*i,8).replace(/µ|μ|Âµ/g,'u').toLowerCase();
    const samples=read(216),offset=stride;
    check(Number.isSafeInteger(samples)&&samples>0,'通道采样数无效。');
    stride+=samples*size;
    if(/annotat|status|trigger|marker|event|stim|ECG|EKG|EOG|EMG|GYRO|AUX|resp|pulse|acceler|EXG|GSR|TEMP|^ACC/i.test(label))continue;
    const min=read(104),max=read(112),lo=read(120),hi=read(128),fs=samples/duration;
    const scale=({uv:1,mv:1000,v:1e6,nv:.001})[unit];
    if(!scale||![min,max,lo,hi].every(Number.isFinite)||min===max||hi<=lo||fs<60||fs>32768)continue;
    const gain=(max-min)*scale/(hi-lo);
    channels.push({i,label:label||'CH'+(i+1),samples,fs,offset,gain,bias:min*scale-lo*gain});
  }
  check(channels.length,'未发现可分析的电压通道。请核对单位和采样率（至少 60 Hz）。');
  const count=(total-start)/stride;
  check(Number.isSafeInteger(count)&&count>0&&(declared===-1||count===declared),'文件长度与记录数不符，可能仍在写入或文件已截断。');
  const pick=channels.findIndex(c=>/(^|\s)C3\b/i.test(c.label));
  return {size,format:bdf?'BDF':'EDF',channels,start,duration,stride,count,pick:Math.max(0,pick),discontinuous:/\+D/i.test(str(192,44))};
}
function spectrum(samples,fs) {
  // One-sided power of a detrended Hann window, normalized for zero padding and window energy.
  let n=1;
  while(n<samples.length)n*=2;
  const re=new Float64Array(n),im=new Float64Array(n);
  const avg=samples.reduce((v,a)=>v+a,0)/samples.length;
  let energy=0;
  for(let i=0;i<samples.length;i++){
    const w=.5-.5*Math.cos(2*Math.PI*i/(samples.length-1));
    energy+=w*w;re[i]=(samples[i]-avg)*w;
  }
  for(let i=1,j=0;i<n;i++){
    let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;
    j^=bit;if(i<j)[re[i],re[j]]=[re[j],re[i]];
  }
  for(let len=2;len<=n;len*=2){
    for(let j=0;j<len/2;j++){
      const a=-2*Math.PI*j/len,x=Math.cos(a),y=Math.sin(a);
      for(let l=j;l<n;l+=len){
        const r=l+len/2,t=x*re[r]-y*im[r],u=x*im[r]+y*re[r];
        re[r]=re[l]-t;im[r]=im[l]-u;re[l]+=t;im[l]+=u;
      }
    }
  }
  const result={delta:0,theta:0,alpha:0,smr:0,beta:0};
  for(let i=1;i<n/2&&i*fs/n<30;i++){
    const f=i*fs/n,p=2*(re[i]**2+im[i]**2)/(n*energy);
    if(f>=.5)result[f<4?'delta':f<8?'theta':f<13?'alpha':'beta']+=p;
    if(f>=12&&f<15)result.smr+=p;
  }
  return result;
}
async function binary(file,select){
  const h=header(await file.slice(0,256*4097).arrayBuffer(),file.size);
  const index=select??h.pick,c=h.channels[index];
  check(c,'未找到所选通道。');
  const target=Math.min(h.discontinuous?c.samples:Infinity,Math.round(2*c.fs),h.count*c.samples);
  check(target>=Math.ceil(.5*c.fs),'连续数据不足 0.5 秒，无法计算频段功率。');
  const chunk=Math.max(1,Math.floor(4*1024*1024/h.stride));
  const x=new Float64Array(target),rows=[];
  let used=0,begin=0;
  function emit(){
    rows.push({session:rows.length+1,time:begin/c.fs,...spectrum(x.subarray(0,used),c.fs)});
    used=0;
  }
  for(let first=0;first<h.count;first+=chunk){
    const end=Math.min(h.count,first+chunk);
    const view=new DataView(await file.slice(h.start+first*h.stride,h.start+end*h.stride).arrayBuffer());
    for(let r=first;r<end;r++){
      for(let j=0,pos=(r-first)*h.stride+c.offset;j<c.samples;j++,pos+=h.size){
        if(!used)begin=r*c.samples+j;
        const v=h.size===2?view.getInt16(pos,true):view.getUint16(pos,true)+(view.getInt8(pos+2)<<16);
        x[used++]=v*c.gain+c.bias;
        if(used===target)emit();
      }
      if(h.discontinuous){if(used>=.5*c.fs)emit();used=0}
    }
  }
  if(used>=.5*c.fs)emit();
  return {rows,format:h.format,index,channels:h.channels.map(x=>x.label),fs:c.fs,duration:h.duration*h.count,discontinuous:h.discontinuous};
}
function csv(body){
  const lines=body.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(l=>l.trim());
  check(lines.length>1,'CSV 需要表头和至少一行数据。');
  const sep=lines[0].includes('\t')?'\t':lines[0].includes(';')?';':',';
  const split=l=>l.split(sep).map(x=>x.trim().replace(/^"|"$/g,'').trim());
  const keys=split(lines[0]).map(x=>x.toLowerCase().replace(/[\s(（%].*$/,''));
  const cols=[...bands,...extra];
  check(cols.some(k=>keys.includes(k)),'CSV 请使用频段汇总表，表头示例为 session,alpha,beta,smr,theta,delta。');
  const rows=lines.slice(1).map((line,i)=>{
    const a=split(line),r={session:a[keys.indexOf('session')]||i+1};
    check(a.length===keys.length,'CSV 第 '+(i+2)+' 行列数不符。');
    for(const k of cols){
      const s=a[keys.indexOf(k)];
      if(!s||/^(na|nan|n\/a|-)$/i.test(s))continue;
      const v=Number(s.replace(/%$/,''));
      check(Number.isFinite(v)&&(!bands.includes(k)||v>=0),'CSV 第 '+(i+2)+' 行的 '+k+' 数值无效。');r[k]=v;
    }
    return r;
  }).filter(r=>cols.some(k=>k in r));
  check(rows.length,'CSV 没有可读取的指标。');
  return {format:'CSV',rows,channels:[]};
}
if(typeof module!=='undefined')module.exports={header,binary,csv,spectrum};
else self.onmessage=async({data:{file,index}})=>{
  try{
    const result=/\.csv$/i.test(file.name)?csv(await file.text()):await binary(file,index);
    self.postMessage(result);
  }catch(e){self.postMessage({error:e.message})}
};
