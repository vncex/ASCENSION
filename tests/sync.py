"""Two simulated devices sharing one Claude account store (the hosted version's sync path, against a stand-in database)."""
from playwright.sync_api import sync_playwright
DB={}; writes=[0]
MOCK="""(()=>{const subs=[];const mk=(id,b)=>({id,exists:true,data:()=>b,metadata:{fromCache:false}});let last={};
const read=async()=>{const all=JSON.parse(await window.__all());const ch=[];for(const k in all)if(JSON.stringify(all[k])!==JSON.stringify(last[k]))ch.push({type:'modified',doc:mk(k,all[k])});const first=!subs.f;subs.f=1;last=all;if(first||ch.length)subs.forEach(f=>f({docs:Object.keys(all).map(k=>mk(k,all[k])),docChanges:()=>ch,metadata:{fromCache:false}}))};
const db={collection:()=>({onSnapshot:(f)=>{subs.push(f);read();setInterval(read,400)},doc:(id)=>({set:(b)=>window.__set(id,JSON.stringify(b))})})};
window.claude={use:async n=>n==='db'?db:n==='user'?{id:async()=>'u1'}:null}})()"""
import json
def dev(b):
    c=b.new_context(viewport={'width':390,'height':844},timezone_id='America/New_York'); g=c.new_page(); g.on('pageerror',lambda e:print('ERR',e))
    g.expose_function('__all',lambda:json.dumps(DB)); 
    def st(k,v): DB[k]=json.loads(v); writes[0]+=1
    g.expose_function('__set',st); g.add_init_script(MOCK); g.goto('http://localhost:8123/'); return g
n=lambda g:g.evaluate("document.querySelectorAll('.cells i.on').length")
click=lambda g,i:g.evaluate(f"document.querySelectorAll('[data-a=check]')[{i}].click()")
with sync_playwright() as p:
    b=p.chromium.launch(); A=dev(b); A.click('[data-s="1"]'); A.wait_for_timeout(1500); click(A,0); click(A,5); A.wait_for_timeout(6000)
    B=dev(b); B.wait_for_selector('.cells',timeout=15000); B.wait_for_timeout(800); r1=n(B); click(B,9); B.wait_for_timeout(2500); r2=n(A); click(A,0); A.wait_for_timeout(2500); r3=n(B)
    w=writes[0]; B.wait_for_timeout(3000); quiet=writes[0]-w; B.reload(); B.wait_for_selector('.cells'); B.wait_for_timeout(2500); again=writes[0]-w-quiet
    print('second device loads the first device\'s day',r1==2,'| edits reach the other device both ways',(r2,r3)==(3,2),'| no write loop',quiet==0,'| relaunch writes',again)
    A.evaluate("document.querySelector('#menu button').click()"); A.click('#nav [data-v=settings]'); A.evaluate("document.querySelector('[data-a=backup]').click()"); A.wait_for_timeout(500); print('copy fallback when saving is unavailable',A.evaluate("JSON.parse(document.querySelector('#copytext').value).app")=='ASCENSION')
