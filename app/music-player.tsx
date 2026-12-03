import { useEffect, useRef, useState } from 'react';
import { Music2, Play, Pause, X, Repeat2 } from 'lucide-react';

export default function MusicPlayer({ zh }: { zh: boolean }) {
  const [open,setOpen]=useState(true);
  const [status,setStatus]=useState<'loading'|'playing'|'paused'|'blocked'|'error'>('loading');
  const player=useRef<HTMLAudioElement>(null),autoPending=useRef(true);
  const t=(en:string,cn:string)=>zh?cn:en;
  function play(){
    const audio=player.current;
    if(!audio)return;
    if(audio.error)audio.load();
    void audio.play().catch(error=>{
      if(player.current!==audio||error.name==='AbortError')return;
      autoPending.current=error.name==='NotAllowedError';
      setStatus(autoPending.current?'blocked':'error');
    });
  }
  useEffect(()=>{
    const audio=player.current;
    if(!open||!audio)return;
    autoPending.current=true;setStatus('loading');audio.volume=0.35;play();
    const unlock=(event:Event)=>{
      if(!event.isTrusted||!autoPending.current)return;
      if(event.target instanceof Element&&event.target.closest('.music-panel'))return;
      play();
    };
    document.addEventListener('pointerdown',unlock,true);
    document.addEventListener('keydown',unlock,true);
    return()=>{
      autoPending.current=false;
      document.removeEventListener('pointerdown',unlock,true);
      document.removeEventListener('keydown',unlock,true);
      audio.pause();audio.removeAttribute('src');audio.load();
    };
  },[open]);
  function toggle(){
    const audio=player.current;
    if(!audio)return;
    if(!audio.paused){autoPending.current=false;audio.pause();}
    else play();
  }
  return <section className={`music-panel ${open?'expanded':''}`} aria-label={t('Christmas music','圣诞音乐')}>
    <div className="music-heading"><span className="music-icon"><Music2 size={21} strokeWidth={1.5}/></span><div className="music-title"><span>{t('A LITTLE CHRISTMAS MUSIC','来点圣诞音乐')}</span><strong>Christmas 2026</strong></div>
      {open?<div className="music-controls"><button type="button" className="music-start" onClick={toggle} aria-label={status==='playing'?t('Pause music','暂停音乐'):t('Play music','播放音乐')}>{status==='playing'?<Pause size={16}/>:<Play size={16}/>}</button><button type="button" className="music-close" aria-label={t('Stop music and close player','关掉音乐播放器')} onClick={()=>{autoPending.current=false;player.current?.pause();setOpen(false);}}><X size={19}/></button></div>:<button type="button" className="music-start" onClick={()=>setOpen(true)}><Play size={16}/>{t('Play music','播放音乐')}</button>}
    </div>
    {open&&<div className="music-body">
      <audio ref={player} src="/music/LinkBridge.mp3" controls loop preload="auto" aria-label={t('Christmas 2026 music player','Christmas 2026 音乐播放器')} onPlaying={()=>{autoPending.current=false;setStatus('playing');}} onPause={()=>{autoPending.current=false;setStatus('paused');}} onError={()=>{autoPending.current=false;setStatus('error');}}/>
      <div className="music-meta"><span><Repeat2 size={14}/>{t('On repeat','循环播放')}</span></div>
      <p className="music-status" role="status">{status==='playing'?t('Music’s on. Pause it or turn it down whenever you like.','音乐放着啦，想暂停或调小声都可以。'):status==='paused'?t('Taking a music break. Press play to carry on.','音乐先暂停了，想听再按播放。'):status==='blocked'?t('Tap the page or hit play to get the music going.','点一下页面，或按播放，就有音乐啦。'):status==='error'?t('The music didn’t load. Hit play to try again.','音乐没放出来，按播放再试一次。'):t('Getting the music ready…','音乐马上就来……')}</p>
    </div>}
  </section>;
}
