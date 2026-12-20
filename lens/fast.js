/* On-device first pass. These glyphs come from the current device, not
   the input, a server font, the example catalogue, or a stored transcript. */
(() => {
  'use strict';
  const D=16, stride=D*D;
  const alphabet='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz:/-.,()&ﬁﬂ';
  const han=s=>/[\u3400-\u9fff]/.test(s);
  const fonts={han:'"PingFang SC","Noto Sans CJK SC",sans-serif',latin:'Arial,sans-serif'};
  let common;
  function hanList(){
    const known=new Set();
    const read=(label,first,last,low)=>{
      const bytes=[];
      for(let i=first;i<=last;i++)for(let j=low;j<=254;j++){
        if(label==='big5'&&(j>126&&j<161))continue;
        bytes.push(i,j);
      }
      for(const ch of new TextDecoder(label).decode(Uint8Array.from(bytes)))if(han(ch))known.add(ch);
    };
    read('gb18030',176,215,161);
    common=new Set(known);
    read('big5',164,198,64);
    return Array.from(known).join('');
  }
  const clip=(v,a,b)=>Math.max(a,Math.min(v,b));
  // Tight ink bounds. Rectangles are half-open throughout.
  function trim(im,l,t,r,b,cut=110){
    const {p,w}=im;
    let x0=r,x1=l,y0=b,y1=t,ink=0;
    for(let y=t;y<b;y++)for(let x=l,i=y*w+l;x<r;x++,i++)if(p[i]>=cut){
      if(x<x0)x0=x;if(x>=x1)x1=x+1;if(y<y0)y0=y;y1=y+1;ink++;
    }
    return ink?{l:x0,t:y0,r:x1,b:y1,w:x1-x0,h:y1-y0,ink}:null;
  }
  // Resample the ink into a small, centred, contrast-normalised feature.
  function descriptor(im,box,out,off,marks,k,buffer){
    const {p,w}=im,{l,t,r,b,w:sw,h:sh}=box;
    const cells=buffer?buffer.fill(0):new Float32Array(stride);
    const sx=D/sw,sy=D/sh;
    for(let y=t;y<b;y++){
      const yy=clip((y-t+.5)*sy-.5,0,D-1.001),i=yy|0,v=yy-i;
      for(let x=l,f=y*w+l;x<r;x++,f++){
        const n=p[f];if(!n)continue;
        const xx=clip((x-l+.5)*sx-.5,0,D-1.001),j=xx|0,u=xx-j,a=i*D+j;
        cells[a]+=n*(1-v)*(1-u);cells[a+1]+=n*(1-v)*u;
        cells[a+D]+=n*v*(1-u);cells[a+D+1]+=n*v*u;
      }
    }
    let sum=0,sumSq=0;
    for(let i=0;i<stride;i++){
      const z=cells[i];sum+=z;sumSq+=z*z;
    }
    const avg=sum/stride,scale=1280/Math.sqrt(Math.max(1,sumSq-sum*avg));
    for(let i=0;i<stride;i++)out[off+i]=Math.round((cells[i]-avg)*scale);
    // Coarse sign of each 2x2 cell, for rapidly rejecting unrelated glyphs.
    if(marks){
      let m=0,n=0,bit=1;
      for(let i=0;i<stride;i+=2*D)for(let j=i;j<i+D;j+=2){
        if(cells[j]+cells[j+1]+cells[j+D]+cells[j+D+1]>=4*avg){
          if(i<stride/2)m|=bit;else n|=bit;
        }
        bit=bit<<1||1;
      }
      marks[k*2]=m;marks[k*2+1]=n;
    }
  }
  function bits(x){
    x=x-((x>>>1)&0x55555555);
    x=(x&0x33333333)+((x>>>2)&0x33333333);
    return (((x+(x>>>4))&0x0F0F0F0F)*0x01010101)>>>24;
  }
  function makeAlphabet(ranges,prev=null,reserve=0){
    const count=ranges.reduce((a,r)=>a+r.chars.length,reserve);
    const vec=prev?.vec||new Int16Array(stride*count),marks=prev?.marks||new Int32Array(count*2);
    const wh=prev?.wh||new Float32Array(count),sizes=prev?.sizes||new Float32Array(count);
    const symbols=prev?.symbols||[],cell=32,cols=32,chunk=cols*20;
    const surface=document.createElement('canvas');surface.width=cell*cols;surface.height=cell*(chunk/cols);
    const c=surface.getContext('2d',{willReadFrequently:true});
    let ix=symbols.length;
    const scratch=new Float32Array(stride);
    for(const {chars,face,weight,px=26} of ranges){
      c.font=weight+' '+px+'px '+face;
      c.textAlign='center';c.textBaseline='middle';
      for(let base=0;base<chars.length;base+=chunk){
        const len=Math.min(chunk,chars.length-base);
        c.clearRect(0,0,surface.width,surface.height);
        for(let i=0;i<len;i++)c.fillText(chars[base+i],(i%cols+.5)*cell,((i/cols|0)+.5)*cell);
        const w=surface.width,h=Math.ceil(len/cols)*cell;
        const rgba=c.getImageData(0,0,w,h).data,p=new Uint8Array(w*h);
        for(let n=0;n<p.length;n++)p[n]=rgba[n*4+3];
        const im={p,w,h};
        for(let i=0;i<len;i++){
          const x=(i%cols)*cell,y=(i/cols|0)*cell;
          const box=trim(im,x,y,x+cell,y+cell);
          if(!box)continue;
          descriptor(im,box,vec,ix*stride,marks,ix,scratch);
          symbols.push(chars[base+i]);wh[ix]=box.w/box.h;sizes[ix]=box.h/px;ix++;
        }
      }
    }
    surface.width=surface.height=1;
    return {symbols,vec,wh,sizes,marks};
  }
  let letters,characters,chars,secondary=false,expand=false;
  function getLatin(){
    if(!letters)letters=makeAlphabet([
      {chars:alphabet,face:fonts.latin,weight:400},
      {chars:alphabet,face:fonts.latin,weight:700},
      {chars:alphabet,face:fonts.han,weight:500},
      {chars:alphabet,face:fonts.han,weight:700},
      {chars:alphabet,face:'"Helvetica Neue",sans-serif',weight:400,px:28},
      {chars:alphabet,face:'"Helvetica Neue",sans-serif',weight:700,px:28}
    ]);
    return letters;
  }
  function getHan(){
    // A clear screenshot generally needs just one family. Reserve capacity
    // for a second one without drawing it until there is ambiguity.
    if(!characters){
      chars=hanList();
      characters=makeAlphabet([{chars,face:fonts.han,weight:500}],null,chars.length);
    }
    if(expand&&!secondary){
      makeAlphabet([{chars,face:'"Heiti TC","STHeiti",sans-serif',weight:400,px:27}],characters);
      secondary=true;
    }
    return characters;
  }
  function match(im,q,kind,em=0,top=1){
    const lib=kind==='han'?getHan():getLatin();
    const {symbols,vec,sizes,wh,marks}=lib,ratio=q.w/q.h;
    const feature=new Int16Array(stride),key=new Int32Array(2);
    descriptor(im,q,feature,0,key,0);
    const out=[];
    let best=-2,max=23;
    for(let i=0;i<symbols.length;i++){
      if(kind==='digit'&&!(symbols[i]>='0'&&symbols[i]<='9'))continue;
      if(kind==='han'){
        const dist=bits(key[0]^marks[2*i])+bits(key[1]^marks[2*i+1]);
        if(dist>max)continue;
      }
      const shape=Math.abs((wh[i]-ratio)/(wh[i]+ratio));
      if(shape>.45)continue;
      let dot=0;
      for(let j=0,z=i*stride;j<stride;j++)dot+=feature[j]*vec[z+j];
      let score=dot/(1280*1280)-shape*(kind==='han'?.28:.38);
      if(em)score-=Math.min(.28,Math.abs(q.h/em-sizes[i])*.52);
      if(score<=best)continue;
      const e={s:symbols[i],score};
      const old=out.findIndex(o=>o.s===e.s);
      if(old>=0){
        if(out[old].score>=score)continue;
        out.splice(old,1);
      }
      const at=out.findIndex(o=>o.score<score);
      if(at<0)out.push(e);else out.splice(at,0,e);
      if(out.length>top)out.pop();
      if(out.length===top){best=out[top-1].score;if(best>.83)max=17}
    }
    return out;
  }
  function segments(im,y0=0,y1=im.h,x0=0,x1=im.w,cut=106){
    const {w,p}=im;let start=-1;const runs=[];
    for(let x=x0;x<=x1;x++){
      let high=false;
      if(x<x1)for(let j=y0*w+x;j<y1*w;j+=w)if(p[j]>=cut){high=true;break}
      if(high&&start<0)start=x;
      else if(!high&&start>=0){runs.push(trim(im,start,y0,x,y1,cut));start=-1}
    }
    return runs;
  }
  function fromGray(gray,w,h,low=26,high=204){
    const p=new Uint8Array(gray.length);
    for(let i=0;i<p.length;i++)p[i]=clip((255-gray[i]-low)*255/(high-low),0,255);
    return {p,w,h};
  }


  const percentile=(a,k)=>a.slice().sort((v,u)=>v-u)[Math.min(a.length-1,Math.floor(a.length*k))]||0;
  function punctuation(im,q,H,y0,y1){
    if(q.h<.44*H){
      if(q.w>H*.27&&q.h<.25*H&&q.w>q.h*1.62)return q.w>.87*H?'一':'-';
      if(q.w>H*.25&&q.h>.18*H)return '。';
      if(q.h>q.w*1.28&&q.b>=y1-H*.15)return ',';
      return '.';
    }
    if(q.w<H*.26){
      
      let n=0,last=false;
      for(let y=q.t;y<q.b;y++){
        let on=false;
        for(let x=q.l;x<q.r;x++)if(im.p[y*im.w+x]>=115){on=true;break}
        if(on&&!last)n++;
        last=on;
      }
      if(n===2)return q.h<H*.81?':':'!';
      if(q.h>H*.73&&q.w<H*.207&&q.ink<q.h*q.h*.18&&q.ink/(q.w*q.h)<.85)return '|';
    }
  }
  function latinMatch(im,q,H,split=true){
    const punct=punctuation(im,q,H,q.t,q.b);
    if(q.w<H*.226&&q.h>H*.76)return {s:punct==='!'||punct===':'?'i':'l',score:.88};
    if(punct)return {s:punct,score:.87};
    const matches=match(im,q,'latin',H/.725,8);
    let top=matches[0]||{s:'?',score:0};
    if(q.h<H*.83&&/[COSUVWXZ]/.test(top.s))top={...top,s:top.s.toLowerCase()};
    if(split&&top.score<.69&&q.w>H*.79&&q.w<2.1*H&&q.w>q.h*.94){
      const cuts=[];
      for(let x=q.l+Math.floor(q.w*.24);x<q.r-Math.floor(q.w*.24);x++){
        let n=0;
        for(let y=q.t;y<q.b;y++)n+=im.p[y*im.w+x];
        if(n<q.h*105)cuts.push([n,x]);
      }
      for(const [,x] of cuts.sort((a,b)=>a[0]-b[0]).slice(0,10)){
        const x1=trim(im,q.l,q.t,x,q.b),x2=trim(im,x,q.t,q.r,q.b);
        if(!x1||!x2)continue;
        const a=latinMatch(im,x1,H,false),b=latinMatch(im,x2,H,false);
        const score=(a.score+b.score)*.5-.055;
        if(Math.min(a.score,b.score)>.45&&score>Math.max(.58,top.score))top={s:a.s+b.s,score};
      }
    }
    return top;
  }
  function readRow(im,y0,y1,kind='plain',debug=false,x0=0,x1=im.w){
    let runs=segments(im,y0,y1,x0,x1).filter(q=>q.ink>=3);
    if(!runs.length||runs.length>140)return;
    const H=percentile(runs.filter(q=>q.h>=(y1-y0)*.52).map(q=>q.h),.78);
    if(H<9||y1-y0>H*1.72)return;
    runs=runs.filter(q=>q.ink>=Math.max(3,H*H*.009));
    const latin=kind==='latin',numeric=kind==='date',plain=kind==='plain'||latin;
    const letters=[];
    let marker;
    for(let i=0;i<runs.length;){
      const q=runs[i],start=q.l;
      let cand,alts=[],end=i,box=q;
      for(let j=i;j<Math.min(i+5,runs.length);j++){
        if(j>i&&(latin||numeric||runs[j].l-runs[j-1].r>H*.29||runs[j].r-start>H*1.24))break;
        const f=j===i?q:trim(im,start,y0,runs[j].r,y1,106);
        if(!f)continue;
        const c=[];
        if(j===i){
          const punct=punctuation(im,f,H,y0,y1);
          if(latin)c.push(latinMatch(im,f,H));
          else{
          if(punct)c.push({s:punct==='。'&&kind==='date'?'.':punct,score:.86});
          if(!punct&&f.w<=f.h*1.35){
            const a=match(im,f,plain?'latin':'digit',0,5);
            for(const alt of a){
              const isNum=/[0-9]/.test(alt.s);
              const penalty=isNum?0:latin?.002:/[a-zA-Z]/.test(alt.s)?.095:.14;
              c.push({s:alt.s,score:alt.score-penalty});
            }
          }
          }
        }
        if(!latin&&!numeric&&f.h>=H*.49&&f.h<=H*1.33&&f.w>=H*.43&&f.w<=H*1.32){
          const hanMatches=match(im,f,'han',0,kind==='caption'?40:4);
          for(const v of hanMatches){
            c.push({s:v.s,score:v.score-(f.h<H*.79?.08:0)-(j>i?.015:0)});
          }
        }
        c.sort((a,b)=>b.score-a.score);
        if(c.length&&(!cand||c[0].score>cand.score)){
          cand=c[0];end=j;alts=c;box=f;
        }
        if(f.w>=H*.84||j===i&&cand?.score>.91&&f.h>=H*.47)break;
      }
      if(!cand||cand.score<.40)cand={s:'?',score:0};
      // GB2312 level one is useful as a weak tie-breaker for isolated,
      // low resolution place names. Only consider close visual matches.
      if(kind==='place'&&han(cand.s)&&!common.has(cand.s)){
        const close=alts.find(a=>common.has(a.s)&&a.score>cand.score-.04);
        if(close)cand=close;
      }
      if(kind==='caption'){
        // Restrict timing markers at a month/day boundary to viable words.
        const left=letters.map(x=>x.s).join('');
        const timeMark=/^\d{1,2}[.\/-]\d{1,2}$/.test(left);
        const isSuffix=runs[end+1]&&end+1===runs.length-1;
        if(timeMark||isSuffix){
          const m=alts.find(e=>(timeMark?/^[早晚上中下]$/:/^[晚午聚展演年大音]$/).test(e.s)&&e.score>.542&&e.score>cand.score-.138);
          if(m)cand=m;
          // A date caption can repeat a period glyph in the name. Compare
          // its actual ink against the first instance before resolving a tie.
          if(timeMark&&m){
            const feature=new Int16Array(stride);
            descriptor(im,box,feature,0);
            marker={...m,feature};
          }else if(marker&&isSuffix&&!m&&cand.score<.8){
            const feature=new Int16Array(stride);
            descriptor(im,box,feature,0);let dot=0;
            for(let k=0;k<stride;k++)dot+=feature[k]*marker.feature[k];
            if(dot>1280*1280*.81)cand={s:marker.s,score:Math.min(marker.score,cand.score)};
          }
        }
      }
      // Treat a classifier as possible only when its visual match is
      // already very close. Do not substitute or guess a number.
      const unit=han(cand.s)&&/\d/.test(letters[letters.length-1]?.s||'')?
        alts.find(v=>/^[個个]$/.test(v.s)&&v.score>=.68&&v.score>=cand.score-.06):null;
      letters.push({...cand,unit,l:start,r:box.r,y:box.t,h:box.h,...(debug?{a:alts.slice(0,6).map(o=>o.s+Math.round(o.score*100)).join('/')}:{})});
      i=end+1;
    }
    let text='',sum=0,minDigit=1,digits=0,last;
    for(let i=0;i<letters.length;i++){
      const ch=letters[i];
      if(ch.unit&&letters[i+1]?.s==='工'&&letters[i+2]?.s==='作'&&/[日天]/.test(letters[i+3]?.s||'')){
        ch.s=ch.unit.s;ch.score=ch.unit.score;
      }
      if(last){
        const gap=(ch.l-last.r)/H;
        if(gap>(latin?.32:kind==='title'?.28:.48)&&ch.s!==':'&&last.s!==':')text+=' ';
      }
      text+=ch.s;
      if(/\d/.test(ch.s)){digits++;minDigit=Math.min(minDigit,ch.score)}
      sum+=ch.score;
      last=ch;
    }
    if(latin){
      text=text.normalize('NFKC').replace(/!(?=[a-z])/g,'i').replace(/\b([12])[oO](?=\d{2}\b)/g,(_,y)=>y+'0')
        .replace(/\b(\d{1,2}:\d) (?=\d(?:\s*[ap]\.?m\.?)?\b)/gi,'$1')
        .replace(/\b(20) (?=\d{2}(?:\s|$))/g,'$1');
    }
    return {text:text.trim(),confidence:Math.round(sum*100/Math.max(1,letters.length)),minDigit,digits,H,...(debug?{letters}:{})}
  }
  // Find whitespace that stays clear through an entire text block. Treat
  // it as a column boundary only if there is substantial text on both sides.
  // Scale thresholds by the median letter height, not a phone resolution.
  function gutters(group){
    const em=percentile(group.map(r=>r.b-r.t),.5);
    const ink=group.flatMap(r=>r.ink).sort((a,b)=>a.l-b.l);
    const gaps=[];
    let right=ink[0].r,first=ink[0].l,last=ink.reduce((n,q)=>Math.max(n,q.r),0);
    for(const q of ink){
      if(q.l-right>=1.12*em&&right-first>=1.12*em&&last-q.l>=1.12*em){
        const x=(right+q.l)>>1;
        const across=group.filter(r=>r.ink[0].l<x&&r.ink[r.ink.length-1].r>x).length;
        if(across && (group.length>1||q.l-right>=1.7*em))gaps.push(x)
      }
      right=Math.max(q.r,right);
    }
    return gaps.length<=4?gaps:[];
  }
  // Reattach wrapped calendar values *within* a block only. Do not join an
  // ordinary chat timestamp to a separate message, or fuse adjacent cards.
  function reflow(part,latin){
    const result=[];
    for(const item of part){
      const last=result[result.length-1],s=item.text;
      if(!last||!s||item.confidence<68||last.confidence<68){result.push(item);continue}
      const p=last.text;
      const dateBreak=/(?:\d年\d{0,2}|\d月\d{0,2}|20\d{2}|\d{1,2})$/.test(p)&&/^(?:年|月|日|[號号]|\d{1,2}[年月日号號])/.test(s);
      const clockBreak=/(?:\d{1,2}月\d{1,2}[日号號]?|\d{1,4}[./-]\d{1,2}[./-]\d{1,4}|(?:時[間间]|截止|日期|限期)[:：]?)$/.test(p)&&/^(?:[上下]午|晚上|早上)?\d{1,2}[:時时點点]\d{0,2}/.test(s);
      const unitBreak=/[上下]$/.test(p)&&/^午/.test(s)||/\d[:：]\d?$/.test(p)&&/^\d{1,2}(?:\D|$)/.test(s);
      const continuation=latin&&!/[.!?;]$/.test(p)&&
        (/^(?:[ap]\.?m\.?\b|20\d\d\b|on \d|at \d|cancel(?:l?ed)?\b|(?:is|was|has|are) (?:still|cancel|due)|(?:by|before|after) \d)/i.test(s)||
         /\b(?:the|for|on|by|is|has been|from|until|before|at|to|of|still)$/i.test(p));
      const wrapped=last.inColumn&&item.inColumn&&!/[。!.?？;]$/.test(p)&&
        (!/\d{1,2}[:時时點点]\d/.test(p)||/^(?:前|後|后|改[為为至]|[上下午]|[時时分])/i.test(s))&&
        !/(?:20\d{2}[年./-]|\d{1,2}月\d{1,2})/.test(s)&&
        !/^(?:集合|[發发繳缴]單|[報报]名|地[點点]|[會会][員员]|公開|提交|交件|[會会][議议]時[間间])/.test(s);
      if(!continuation&&!dateBreak&&!clockBreak&&!unitBreak&&!wrapped){result.push(item);continue}
      const space=continuation||clockBreak||/[a-z]$/i.test(p)&&/^[a-z]/i.test(s);
      last.text+= (space?' ':'')+s;
      last.confidence=Math.min(last.confidence,item.confidence);
      last.digits+=item.digits;last.minDigit=Math.min(last.minDigit,item.minDigit);
    }
    return result;
  }
  function blocks(im){
    const {w,h}=im,groups=[];groups.rules=0;
    let start=-1,block=[],bands=0;
    const finish=()=>{if(block.length)groups.push(block);block=[]};
    for(let y=0;y<=h&&bands<60;y++){
      let count=0;
      if(y!==h)for(let i=y*w;i<(y+1)*w;i++)if(im.p[i]>105)count++;
      const hit=count>1&&count<w*.92;
      if(hit&&start===-1)start=y;
      if(!hit&&start>=0){
        const H=y-start;
        if(H>9&&H<Math.min(180,w/4)){
          const ink=segments(im,start,y).filter(q=>q.ink>=Math.max(3,H*H*.009));
          const last=block[block.length-1];
          if(last&&start-last.b>Math.min(H,last.b-last.t)*1.45)finish();
          if(ink.length&&ink.length<=170){
            bands++;
            if(ink.every(q=>q.w>5*H)){groups.rules++;finish()}
            else block.push({t:start,b:y,ink});
          }
        }
        start=-1;
      }
    }
    finish();
    groups.truncated=bands>=60;
    return groups;
  }
  // Feed the fallback recognizer an ordered strip of cards, so a second
  // pass cannot join a date on the left to a time on the right. Only do
  // this for grids with clear, bounded text; photographs stay intact.
  function repack(packet){
    const {width:w,height:h,gray,colourful}=packet;
    if(colourful||w<240||h<75)return;
    const im=fromGray(gray,w,h,32,203),groups=blocks(im);
    const grid=groups.map(rows=>({rows,cuts:[0,...gutters(rows),w]}));
    if(groups.truncated||(!grid.some(g=>g.cuts.length>2)&&groups.rules<2))return;
    const strips=[];
    for(const {rows,cuts} of grid)for(let k=1;k<cuts.length;k++){
      const part=[];
      for(const row of rows){
        const box=trim(im,cuts[k-1],row.t,cuts[k],row.b,106);
        if(box)part.push(box);
      }
      if(!part.length)continue;
      const em=Math.max(...part.map(q=>q.h));
      const wrap=part.length<=3 && (cuts.length>2||groups.rules>=2) &&
        part.every(q=>q.h>=em*.55);
      if(wrap)strips.push(part);else for(const q of part)strips.push([q]);
    }
    if(!strips.length||strips.length>48)return;
    const pad=20;
    const lines=strips.map(a=>{
      const height=Math.max(...a.map(q=>q.h));
      const gap=Math.round(height*.18);
      return {a,gap,height,width:a.reduce((n,q)=>n+q.w+gap,0)}
    });
    const width=2*pad+Math.max(...lines.map(l=>l.width));
    const height=2*pad+lines.reduce((n,l)=>n+Math.ceil(1.52*l.height),0);
    if(width>3700||height>4000||width*height>Math.max(2500000,w*h))return;
    const out=new Uint8Array(width*height).fill(255);
    let y=pad;
    for(const line of lines){
      let x=pad;
      for(const q of line.a){
        const top=y+Math.round((line.height-q.h)*.5);
        for(let i=0;i<q.h;i++){
          const source=(q.t+i)*w+q.l;
          out.set(gray.subarray(source,source+q.w),(top+i)*width+x);
        }
        x+=q.w+line.gap;
      }
      y+=Math.ceil(1.52*line.height);
    }
    gray.fill(0);
    // Very tall characters can be mis-segmented into separate regions by
    // the line model. Bound the median glyph height after reordering.
    const scale=Math.min(1,52/percentile(lines.map(l=>l.height),.5));
    if(scale>=.96){Object.assign(packet,{gray:out,width,height,columns:true});return}
    const W=Math.floor(width*scale),H=Math.floor(height*scale),data=new Uint8Array(W*H);
    for(let j=0;j<H;j++){
      const iy=(j+.5)/scale-.5,y=Math.floor(iy),fy=iy-y;
      for(let i=0;i<W;i++){
        const ix=(i+.5)/scale-.5,x=Math.floor(ix),fx=ix-x,a=y*width+x;
        data[j*W+i]=Math.round((1-fy)*(out[a]*(1-fx)+out[a+1]*fx)+fy*(out[a+width]*(1-fx)+out[a+width+1]*fx));
      }
    }
    out.fill(0);
    Object.assign(packet,{gray:data,width:W,height:H,columns:true});
  }


  function simpleLines(gray,w,h,lang,debug=false){
    const im=fromGray(gray,w,h,32,203),lines=[];
    const groups=blocks(im);
    for(const rows of groups){
      const cuts=[0,...gutters(rows),w];
      for(let column=1;column<cuts.length;column++){
        const l=cuts[column-1],r=cuts[column],part=[];
        for(const band of rows){
          if(band.ink[0].l>=r||band.ink[band.ink.length-1].r<=l)continue;
          const row=readRow(im,band.t,band.b,lang==='eng'?'latin':'plain',debug,l,r);
          if(row)part.push({...row,inColumn:cuts.length>2});
        }
        lines.push(...reflow(part,lang==='eng'));
      }
    }
    return lines;
  }

  function posterLine(gray,w,h,kind,em,debug=false){
    const im=fromGray(gray,w,h);
    const y0=Math.round((h-em)/2),y1=y0+em;
    return readRow(im,y0,y1,kind,debug)||{text:'',confidence:0}
  }
  function recognize({gray,width:w,height:h,colourful},lang,parser,posterOnly=false){
    // Only a calendar-shaped result is allowed to shortcut full recognition.
    // Reject weak digits rather than turning them into a confident deadline.
    if(w<160||h<60)return;
    expand=colourful||secondary;
    if(colourful&&lang!=='eng'&&self.InTimeRead?.readPoster){
      const result=InTimeRead.readPoster(gray,w,h,(...args)=>{
        const a=posterLine(...args);
        return a.minDigit<.555?{text:'',confidence:0}:a;
      },true);
      if(result&&result.confidence>=70&&parser.build(result.text).key==='poster')return result;
    }
    if(posterOnly)return;
    const get=language=>{
      let rows=simpleLines(gray,w,h,language);
      if(!rows.length)return;
      const size=percentile(rows.filter(a=>a.confidence>=78).map(a=>a.H),.58);
      if(!size)return;
      rows=rows.filter(row=>row.H>=size*.65&&row.confidence>=65&&row.text.length>1&&
        !/^\s*\d{1,2}:\d{2}\s*[.。?]/.test(row.text)&&!/\?[^0-9]*\?/.test(row.text));
      const signals=rows.filter(a=>a.digits>0&&/[\d][./年\-月日:時时點点]|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i.test(a.text));
      if(signals.some(a=>a.confidence<72||a.minDigit<.58))return;
      if(!rows.length||rows.length>36)return;
      const confidence=Math.round(rows.reduce((a,r)=>a+r.confidence,0)/rows.length);
      if(confidence<79)return;
      const text=rows.map(a=>a.text).join('\n');
      const relative=parser.references?.(text).matches.length&&confidence>=82&&!text.includes('?');
      if(!relative&&!signals.length)return;
      if(!relative&&!/(?:\d{1,2}月\d{1,2}日|\d{1,4}[.\/-]\d{1,2}[.\/-]\d{1,4}|\d{1,2}[ \n]+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[ ,]+\d{1,2})/i.test(text))return;
      const agenda=parser.build(text);
      if(!agenda.events.length&&!agenda.completed?.length&&!agenda.reference?.matches.length)return;
      if(agenda.events.some(a=>/[?]/.test(a.title+a.location)))return;
      return {text,confidence,language,columns:rows.some(r=>r.inColumn)};
    };
    if(lang==='eng')return get(lang);
    // A CJK reader can still decipher enough English to find a date while
    // corrupting the event title or venue. Compare the Latin reading for
    // predominantly alphabetic text, retaining genuine mixed-script lines.
    const preferLatin=primary=>{
      if(!primary)return;
      const s=primary.text;
      if(/[\u3400-\u9fff]{2}|[年月日時时點点]/.test(s))return;
      const n=(s.match(/[A-Za-z]/g)||[]).length;
      if(n<8||n<5*(s.match(/[\u3400-\u9fff]/g)||[]).length)return;
      const latin=get('eng');
      if(!latin||latin.confidence<primary.confidence+2)return;
      // With strong Latin evidence prefer intact AM/PM, verbs and names.
      // Require the same visible clock values and no CJK date or phrase.
      const clocks=t=>(t.match(/\d{1,2}:\d{2}/g)||[]).sort().join();
      if(latin.confidence>=primary.confidence+5&&clocks(s)&&clocks(s)===clocks(latin.text)&&
         /\d{1,2} (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(latin.text)&&
         /[a-z][\u3400-\u9fff]|[\u3400-\u9fff][a-z]/i.test(s))return latin;
      // Never discard a date or a pending action from a mixed notice.
      const events=text=>parser.build(text).events;
      const other=events(latin.text);
      if(events(s).every(a=>other.some(b=>a.date===b.date&&(!a.time||a.time===b.time))))return latin;
    };
    let primary=get(lang);
    const english=preferLatin(primary);
    if(english)return english;
    if(!expand){
      if(primary&&primary.confidence>=90&&!/[?|]/.test(primary.text))return primary;
      expand=true;
      primary=get(lang);
      const alt=preferLatin(primary);
      if(alt)return alt;
    }
    return primary||get('eng');
  }
  self.QuickReader=Object.freeze({recognize,repack});
})();
