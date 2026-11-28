"""단계 검토 화면 (로컬 전용): 승인 항목을 하나씩 보며 단계 지정·숨기기 → stages, items 수정

- 대상: status='approved' 항목. 검토 필요(needs_review) → 단계 미지정 → 연결 영상 많은 순
- 뜨는 중/한창/식는 중 = stages.override_stage (자동 판정보다 우선, judge.py가 지우지 않음)
- 숨기기 = items.status 'rejected' (엉뚱한 이름, 일반 음식 등)
- 건너뛰기는 DB를 바꾸지 않음. 되돌리기(Z)는 직전 결정 전 상태로 복구
- service role 키(.env)를 쓰므로 127.0.0.1에서만 열고, 다른 사이트에서 온 요청은 거절함. 배포하지 말 것

실행: python3 admin/review.py  → http://127.0.0.1:8765
"""
import json
import sys
from collections import defaultdict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from collector.db import get_client  # noqa: E402
from collector.extract import select_all  # noqa: E402

HOST, PORT = "127.0.0.1", 8765
ALLOWED_HOSTS = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
STAGES = ("rising", "hot", "cooling")
REASON = "검토 화면에서 지정"
db = get_client()


def items_for_review():
    items = select_all(lambda: db.table("items").select("id,name,category,description").eq("status", "approved"))
    if not items:
        return []
    ids = [it["id"] for it in items]
    links = select_all(lambda: db.table("item_videos")
                       .select("item_id,videos(video_id,title,thumbnail_url,channel_title,view_count,published_at)")
                       .in_("item_id", ids))
    aliases = select_all(lambda: db.table("aliases").select("item_id,alias").in_("item_id", ids))
    stages = select_all(lambda: db.table("stages")
                        .select("item_id,auto_stage,override_stage,override_reason,needs_review").in_("item_id", ids))

    videos, alias_map = defaultdict(list), defaultdict(list)
    for r in links:
        if r.get("videos"):
            videos[r["item_id"]].append(r["videos"])
    for r in aliases:
        alias_map[r["item_id"]].append(r["alias"])
    stage_map = {r["item_id"]: r for r in stages}

    out = []
    for it in items:
        vs = sorted(videos[it["id"]], key=lambda v: v.get("view_count") or 0, reverse=True)
        st = stage_map.get(it["id"], {})
        out.append({
            **it,
            "aliases": alias_map[it["id"]],
            "auto_stage": st.get("auto_stage") or "pending",
            "override_stage": st.get("override_stage"),
            "override_reason": st.get("override_reason"),
            "needs_review": bool(st.get("needs_review")),
            "video_count": len(vs),
            "channel_count": len({v.get("channel_title") for v in vs}),
            "videos": vs[:4],
        })
    out.sort(key=lambda x: (not x["needs_review"], x["override_stage"] is not None,
                            -x["video_count"], -x["channel_count"], x["name"]))
    return out


def apply(item_id, body):
    """body: {stage: rising|hot|cooling} / {hide: true} / {restore: {override_stage, override_reason}} (되돌리기)"""
    if "stage" in body:
        if body["stage"] not in STAGES:
            raise ValueError("stage")
        db.table("stages").upsert({"item_id": item_id, "override_stage": body["stage"], "override_reason": REASON},
                                  on_conflict="item_id").execute()
    elif body.get("hide"):
        db.table("items").update({"status": "rejected"}).eq("id", item_id).execute()
    elif "restore" in body:
        prev = body["restore"]
        if prev.get("override_stage") not in (None, "pending", *STAGES):
            raise ValueError("restore")
        db.table("items").update({"status": "approved"}).eq("id", item_id).execute()
        db.table("stages").upsert({"item_id": item_id, "override_stage": prev.get("override_stage"),
                                   "override_reason": prev.get("override_reason")},
                                  on_conflict="item_id").execute()
    else:
        raise ValueError("action")


PAGE = r"""<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>단계 검토</title>
<style>
:root{--bg:#f6f5f2;--card:#fff;--ink:#1d1d1b;--muted:#6b6b66;--line:#e3e1db;--rise:#1f8a4c;--hot:#d35400;--cool:#8e6b3a;--no:#c0392b}
@media (prefers-color-scheme:dark){:root{--bg:#161615;--card:#21211f;--ink:#ecebe7;--muted:#a3a29c;--line:#34342f}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,"Apple SD Gothic Neo",sans-serif}
.wrap{max-width:760px;margin:0 auto;padding:24px 16px 64px}
header{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap}
h1{font-size:20px;margin:0}.meta{color:var(--muted);font-size:13px}
.card{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:22px;margin-top:16px}
.name{font-size:28px;font-weight:700;margin:0 0 6px;word-break:keep-all}
.desc{color:var(--muted);margin:0 0 10px}
.tags{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}
.tag{font-size:12px;padding:2px 8px;border-radius:99px;border:1px solid var(--line);color:var(--muted)}
.tag.set{border-color:var(--hot);color:var(--hot)}
.vids{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
.vid{text-decoration:none;color:inherit;font-size:12px}.vid img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:8px;background:var(--line)}
.vid div{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:4px}
.btns{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:20px}
.sub{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}
button{font:inherit;font-weight:600;padding:14px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer}
button:hover{filter:brightness(.97)}button:disabled{opacity:.4;cursor:default}
.rising{background:var(--rise);color:#fff;border-color:var(--rise)}.hot{background:var(--hot);color:#fff;border-color:var(--hot)}
.cooling{background:var(--cool);color:#fff;border-color:var(--cool)}.hide{border-color:var(--no);color:var(--no)}
.sub button{padding:10px;font-weight:500}
kbd{font-size:11px;opacity:.75;margin-left:6px}
.bar{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;color:var(--muted);font-size:13px}
.log{margin-top:20px;font-size:13px;color:var(--muted)}.log li{margin:2px 0}
.empty{text-align:center;padding:48px 0;color:var(--muted)}
</style></head><body><div class="wrap">
<header><h1>단계 검토</h1><span class="meta" id="count"></span></header>
<div id="view"></div>
<div class="bar"><button id="undo" disabled>되돌리기 <kbd>Z</kbd></button>
<span>뜨는 중 <kbd>A</kbd> · 한창 <kbd>S</kbd> · 식는 중 <kbd>D</kbd> · 숨기기 <kbd>X</kbd> · 건너뛰기 <kbd>Space</kbd></span></div>
<ol class="log" id="log" reversed></ol>
</div>
<script>
let list=[],idx=0,history=[],busy=false;
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const LABEL={rising:"🌱 뜨는 중",hot:"🔥 한창",cooling:"🍂 식는 중",pending:"보류(pending)",hide:"숨김",skip:"건너뜀"};
async function load(){list=await (await fetch("/api/items")).json();idx=0;render();}
function render(){
  const todo=list.slice(idx).filter(c=>!c.override_stage).length;
  $("count").textContent=`남은 항목 ${list.length-idx}개 (단계 미지정 ${todo}개) · 결정 ${history.length}개`;
  $("undo").disabled=!history.length;
  if(idx>=list.length){$("view").innerHTML='<div class="card empty">모든 항목을 봤어요</div>';return;}
  const c=list[idx];
  const vids=c.videos.map(v=>`<a class="vid" href="https://www.youtube.com/watch?v=${esc(v.video_id)}" target="_blank" rel="noopener">
    <img src="${esc(v.thumbnail_url)}" alt=""><div>${esc(v.title)}</div></a>`).join("")||'<span class="meta">연결된 영상 없음</span>';
  $("view").innerHTML=`<div class="card">
    <p class="name">${esc(c.name)}</p>${c.description?`<p class="desc">${esc(c.description)}</p>`:""}
    <div class="tags"><span class="tag">${c.category==="music"?"음악":"음식"}</span>
      <span class="tag">영상 ${c.video_count} · 채널 ${c.channel_count}</span><span class="tag">자동 판정 ${esc(LABEL[c.auto_stage]||c.auto_stage)}</span>
      ${c.needs_review?`<span class="tag set">검토 필요</span>`:""}
      ${c.override_stage?`<span class="tag set">지정됨 ${esc(LABEL[c.override_stage]||c.override_stage)}</span>`:""}
      ${c.aliases.map(a=>`<span class="tag">${esc(a)}</span>`).join("")}</div>
    <div class="vids">${vids}</div>
    <div class="btns"><button class="rising" data-a="rising">🌱 뜨는 중<kbd>A</kbd></button>
      <button class="hot" data-a="hot">🔥 한창<kbd>S</kbd></button>
      <button class="cooling" data-a="cooling">🍂 식는 중<kbd>D</kbd></button></div>
    <div class="sub"><button data-a="skip">건너뛰기<kbd>Space</kbd></button>
      <button class="hide" data-a="hide">숨기기 (사이트에서 빼기)<kbd>X</kbd></button></div></div>`;
  document.querySelectorAll("[data-a]").forEach(b=>b.onclick=()=>decide(b.dataset.a));
}
async function post(body){
  const r=await fetch("/api/set",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  if(!r.ok)throw new Error(await r.text());
}
async function decide(action){
  if(busy||idx>=list.length)return;busy=true;
  const c=list[idx];
  try{
    if(action==="hide")await post({id:c.id,hide:true});
    else if(action!=="skip")await post({id:c.id,stage:action});
    history.push({c,action});idx++;
    $("log").insertAdjacentHTML("afterbegin",`<li>${LABEL[action]} · ${esc(c.name)}</li>`);render();
  }catch(e){alert("저장 실패: "+e.message);}finally{busy=false;}
}
async function undo(){
  if(busy||!history.length)return;busy=true;
  const h=history.pop();
  try{
    if(h.action!=="skip")await post({id:h.c.id,restore:{override_stage:h.c.override_stage,override_reason:h.c.override_reason}});
    idx--;list[idx]=h.c;$("log").firstElementChild?.remove();render();
  }catch(e){history.push(h);alert("되돌리기 실패: "+e.message);}finally{busy=false;}
}
$("undo").onclick=undo;
document.addEventListener("keydown",e=>{if(e.metaKey||e.ctrlKey||e.altKey)return;
  const k=e.key.toLowerCase();
  if(k==="a")decide("rising");else if(k==="s")decide("hot");else if(k==="d")decide("cooling");
  else if(k==="x")decide("hide");else if(k===" "){e.preventDefault();decide("skip");}else if(k==="z")undo();});
load();
</script></body></html>"""


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype="application/json; charset=utf-8"):
        data = body.encode("utf-8") if isinstance(body, str) else body
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _local_only(self):
        """DNS 리바인딩·다른 사이트의 요청 위조(CSRF) 방지: Host와 Origin이 이 서버일 때만 허용"""
        if self.headers.get("Host") not in ALLOWED_HOSTS:
            return False
        origin = self.headers.get("Origin")
        return origin is None or origin.split("://", 1)[-1] in ALLOWED_HOSTS

    def do_GET(self):
        if not self._local_only():
            return self._send(403, "forbidden", "text/plain")
        if self.path == "/":
            self._send(200, PAGE, "text/html; charset=utf-8")
        elif self.path == "/api/items":
            self._send(200, json.dumps(items_for_review(), ensure_ascii=False))
        else:
            self._send(404, "not found", "text/plain")

    def do_POST(self):
        if not self._local_only() or self.headers.get("Content-Type") != "application/json":
            return self._send(403, "forbidden", "text/plain")
        if self.path != "/api/set":
            return self._send(404, "not found", "text/plain")
        try:
            body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            item_id = int(body["id"])
            apply(item_id, body)
        except (ValueError, KeyError, TypeError):
            return self._send(400, "bad request", "text/plain")
        self._send(200, '{"ok":true}')

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"단계 검토 화면: http://{HOST}:{PORT}  (끝내려면 Ctrl+C)")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
