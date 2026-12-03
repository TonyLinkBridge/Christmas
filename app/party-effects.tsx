import { useEffect, useState, type CSSProperties } from 'react';
import { Sparkles, Gift } from 'lucide-react';

export function PartyDecor() {
  return <div className="party-decor" aria-hidden="true"><div className="fairy-lights">{Array.from({length:22},(_,i)=><i key={i} style={{'--bulb': ['#edbc6a','#c1d9a0','#ec8b91','#edcc98'][i%4],animationDelay:`${i%4}s`} as CSSProperties}/>)}</div><div className="snowfall">{Array.from({length:18},(_,i)=><span key={i} style={{left:`${(i*37)%100}%`,fontSize:`${10+(i%4)*4}px`,animationDelay:`-${i*1.7}s`,animationDuration:`${16+i%7}s`} as CSSProperties}>{i%3===0?'❄':'·'}</span>)}</div></div>;
}

export function Confetti() {
  return <div className="confetti" aria-hidden="true">{Array.from({length:40},(_,i)=><i key={i} style={{left:`${(i*31)%100}%`,background:['#e5bd75','#db7187','#a9cbb0','#f9e4bd','#b1a0d9'][i%5],animationDelay:`${(i%9)*.055}s`,'--drift':`${((i*43)%180)-90}px`,'--turn':`${180+(i%7)*95}deg`,borderRadius:i%3===0?'50%':'2px'} as CSSProperties}/>)}</div>;
}

export function SpinMessage({active,slowing,zh}:{active:boolean;slowing:boolean;zh:boolean}) {
  const [beat,setBeat]=useState(0);
  const [count,setCount]=useState(3);
  useEffect(()=>{if(!active)return;setBeat(0);const timer=setInterval(()=>setBeat(n=>(n+1)%4),1600);return()=>clearInterval(timer);},[active]);
  useEffect(()=>{if(!slowing)return;setCount(3);const timer=setInterval(()=>setCount(n=>Math.max(1,n-1)),1000);return()=>clearInterval(timer);},[slowing]);
  if(slowing)return <div className="spin-announcement countdown-announcement" role="status"><span key={count} className="countdown-number">{count}</span><span>{zh?'马上就揭晓……':'Almost there…'}</span></div>;
  if(!active)return <div className="spin-announcement"><Sparkles size={15}/><span>{zh?'转一转，看看今年送给谁。':'Give it a spin. Keep it a secret.'}</span></div>;
  const lines=zh?['今年会抽到谁呢？','先想想，有什么礼物好点子？','等下别笑得太明显。','想停就按，看看你抽到谁！']:['Who’s it going to be?','Got any good gift ideas yet?','Time to practise your poker face.','Ready? Stop the wheel and find out.'];
  return <div className="spin-announcement" role="status"><Sparkles size={17}/><span key={beat} className="changing-message">{lines[beat]}</span></div>;
}

export function GiftReveal({revealed,recipient,onReveal,zh}:{revealed:boolean;recipient:string;onReveal:()=>void;zh:boolean}) {
  const [wrap,setWrap]=useState('berry');
  const wraps=[{id:'berry',en:'Berry red',cn:'圣诞红'},{id:'pine',en:'Evergreen',cn:'圣诞绿'},{id:'gold',en:'Champagne gold',cn:'香槟金'}];
  return <div className={`gift-experience wrap-${wrap}`}>
    {revealed?<div className="recipient-card open"><Confetti/><Gift size={36} strokeWidth={1.2}/><span>{zh?'今年你送给':'YOU’RE BUYING FOR'}</span><strong>{recipient}</strong><small>{zh?'记住啦，先别让对方知道。':'Keep it quiet. Find them something they’ll love.'}</small></div>:<>
      <p className="wrap-caption">{zh?'挑个喜欢的包装，点开看看你抽到谁。':'Pick your wrapping, then tap the gift to see who you got.'}</p>
      <div className="wrap-options" role="group" aria-label={zh?'礼物包装颜色':'Gift wrapping colour'}>{wraps.map(w=><button key={w.id} type="button" className={`wrap-choice ${w.id} ${wrap===w.id?'chosen':''}`} aria-pressed={wrap===w.id} aria-label={zh?w.cn:w.en} title={zh?w.cn:w.en} onClick={()=>setWrap(w.id)}/>)}</div>
      <button type="button" className="unwrap-gift" onClick={onReveal} aria-label={zh?'点开礼物，看看要送给谁':'Open the gift to see who you’re buying for'}><span className="gift-glow"/><span className="parcel"><span className="parcel-box"/><span className="parcel-lid"/><span className="parcel-bow left"/><span className="parcel-bow right"/><span className="parcel-tag">?</span></span><span className="unwrap-hint">{zh?'点一下，看看是谁':'Tap to see who you got.'}</span></button>
    </>}
  </div>;
}
